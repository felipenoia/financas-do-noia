import "server-only";
import {
  toSummaryRow,
  type CategoryInfo,
  type FlowType,
  type SummaryRow,
} from "@/features/dashboard/summary";
import { addMonths, monthKeyOf, monthStart, type MonthKey } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Leituras dos relatórios. Tudo chega já agregado pelo banco (view
// monthly_account_summary e função balance_history), com a sessão do usuário;
// o RLS limita tudo ao dono.

const LOAD_ERROR = "Não foi possível carregar o relatório. Tente novamente.";
/** Tamanho de página do PostgREST (max_rows do Supabase). */
const PAGE_SIZE = 1000;
/** Teto de páginas: bem acima de qualquer uso real, só para não girar sem fim. */
const MAX_PAGES = 20;

export type ReportCategory = CategoryInfo & { kind: FlowType; archived: boolean };
export type ReportAccount = { id: string; name: string; archived: boolean };

export type ReportOptions = {
  categories: ReportCategory[];
  accounts: ReportAccount[];
  /** Primeiro e último ano com movimentações ou saldo inicial. */
  firstYear: number | null;
  lastYear: number | null;
};

export type ReportScope = { categoryId: string | null; accountId: string | null };

export type BalancePoint = { month: MonthKey; balanceCents: number };

function yearOfDate(value: string | null | undefined): number | null {
  return value ? Number(value.slice(0, 4)) : null;
}

function minYear(...values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length > 0 ? Math.min(...present) : null;
}

function maxYear(...values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length > 0 ? Math.max(...present) : null;
}

/** Categorias, contas (inclusive arquivadas) e o intervalo de anos com dados. */
export async function getReportOptions(): Promise<ReportOptions> {
  const supabase = await createSupabaseServerClient();
  const firstTransaction = supabase
    .from("transactions")
    .select("occurred_on")
    .order("occurred_on", { ascending: true })
    .limit(1)
    .maybeSingle();
  const lastTransaction = supabase
    .from("transactions")
    .select("occurred_on")
    .order("occurred_on", { ascending: false })
    .limit(1)
    .maybeSingle();

  const [categories, accounts, first, last] = await Promise.all([
    supabase.from("categories").select("id, name, kind, color, archived_at").order("name"),
    supabase.from("accounts").select("id, name, archived_at, initial_balance_date").order("name"),
    firstTransaction,
    lastTransaction,
  ]);
  for (const result of [categories, accounts, first, last]) {
    if (result.error) throw new Error(LOAD_ERROR);
  }

  const accountRows = accounts.data ?? [];
  const firstAccountYear = minYear(
    ...accountRows.map((row) => yearOfDate(row.initial_balance_date)),
  );
  return {
    categories: (categories.data ?? []).flatMap((row) =>
      row.kind === "income" || row.kind === "expense"
        ? [
            {
              id: row.id,
              name: row.name,
              color: row.color,
              kind: row.kind,
              archived: row.archived_at !== null,
            },
          ]
        : [],
    ),
    accounts: accountRows.map((row) => ({
      id: row.id,
      name: row.name,
      archived: row.archived_at !== null,
    })),
    firstYear: minYear(yearOfDate(first.data?.occurred_on), firstAccountYear),
    lastYear: maxYear(yearOfDate(last.data?.occurred_on)),
  };
}

/**
 * Receitas e despesas agregadas por mês, categoria e situação entre o primeiro
 * e o último mês (inclusive), com os filtros de conta e categoria.
 */
export async function getSummaryRows(
  months: readonly MonthKey[],
  scope: ReportScope,
): Promise<SummaryRow[]> {
  if (months.length === 0) return [];
  const sorted = [...months].sort();
  const start = monthStart(sorted[0] as MonthKey);
  const endExclusive = monthStart(addMonths(sorted[sorted.length - 1] as MonthKey, 1));
  const wanted = new Set(months);

  const supabase = await createSupabaseServerClient();
  const rows: SummaryRow[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    let query = supabase
      .from("monthly_account_summary")
      .select("month, type, status, category_id, total_cents")
      .gte("month", start)
      .lt("month", endExclusive);
    if (scope.accountId) query = query.eq("account_id", scope.accountId);
    if (scope.categoryId) query = query.eq("category_id", scope.categoryId);
    const { data, error } = await query
      .order("month")
      .order("type")
      .order("account_id")
      .order("category_id")
      .order("status")
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error) throw new Error(LOAD_ERROR);

    for (const raw of data) {
      const row = toSummaryRow(raw);
      if (row && wanted.has(row.month)) rows.push(row);
    }
    if (data.length < PAGE_SIZE) return rows;
  }
  throw new Error(LOAD_ERROR);
}

/** Saldo no fim de cada mês (contas ativas, ou só a conta escolhida). */
export async function getBalanceHistory(
  months: readonly MonthKey[],
  accountId: string | null,
): Promise<BalancePoint[]> {
  if (months.length === 0) return [];
  const sorted = [...months].sort();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("balance_history", {
    p_first_month: monthStart(sorted[0] as MonthKey),
    p_last_month: monthStart(sorted[sorted.length - 1] as MonthKey),
    ...(accountId ? { p_account_id: accountId } : {}),
  });
  if (error) throw new Error(LOAD_ERROR);
  return data.map((row) => ({ month: monthKeyOf(row.month), balanceCents: row.balance_cents }));
}
