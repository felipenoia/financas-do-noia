import "server-only";
import { addMonths, monthRange, monthStart, todayIso, type MonthKey } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toSummaryRow, type CategoryInfo, type SummaryRow } from "./summary";

// Leituras do painel. Todas usam o cliente de servidor com a sessão do
// usuário; o RLS (e o security_invoker das views) limita tudo ao dono.

/** Meses exibidos no gráfico de receitas x despesas. */
export const CHART_MONTHS = 6;
/** Itens exibidos em cada lista curta do painel. */
export const LIST_LIMIT = 5;
/** Teto de pendências lidas para somar contas a pagar e a receber. */
const PENDING_FETCH_LIMIT = 500;

const LOAD_ERROR = "Não foi possível carregar o painel. Tente novamente.";

export type BalanceOverview = {
  totalCents: number;
  accountCount: number;
};

export type TransactionKind = "income" | "expense" | "transfer" | "invoice_payment";

export type RecentTransaction = {
  id: string;
  type: TransactionKind;
  description: string;
  amountCents: number;
  occurredOn: string;
  status: "paid" | "pending";
  categoryName: string | null;
  categoryColor: string | null;
  accountName: string;
  destinationAccountName: string | null;
};

export type BillItem = {
  id: string;
  description: string;
  amountCents: number;
  /** Vencimento, ou a data da movimentação quando não há vencimento. */
  dueOn: string;
  overdue: boolean;
  categoryName: string | null;
};

export type BillsOverview = {
  items: BillItem[];
  count: number;
  totalCents: number;
  overdueCount: number;
};

export type DashboardData = {
  balance: BalanceOverview;
  summaryRows: SummaryRow[];
  categories: CategoryInfo[];
  recent: RecentTransaction[];
  payables: BillsOverview;
  receivables: BillsOverview;
  today: string;
};

function asTransactionKind(value: string): TransactionKind {
  if (
    value === "income" ||
    value === "expense" ||
    value === "transfer" ||
    value === "invoice_payment"
  ) {
    return value;
  }
  throw new Error(`Tipo de movimentação desconhecido: ${value}`);
}

function asStatus(value: string): "paid" | "pending" {
  if (value === "paid" || value === "pending") return value;
  throw new Error(`Situação desconhecida: ${value}`);
}

/** Carrega tudo o que o painel mostra para o mês escolhido. */
export async function getDashboardData(month: MonthKey): Promise<DashboardData> {
  const supabase = await createSupabaseServerClient();
  const today = todayIso();
  const { start, endExclusive } = monthRange(month);
  // A janela do gráfico (6 meses) já inclui o mês anterior da comparação.
  const summaryStart = monthStart(addMonths(month, -(CHART_MONTHS - 1)));

  const pendingQuery = (type: "income" | "expense") =>
    supabase
      .from("transactions")
      .select("id, description, amount_cents, due_on, occurred_on, category:categories(name)")
      .eq("type", type)
      .eq("status", "pending")
      // Vence até o fim do mês escolhido, inclusive as atrasadas.
      .or(`due_on.lt.${endExclusive},and(due_on.is.null,occurred_on.lt.${endExclusive})`)
      .limit(PENDING_FETCH_LIMIT);

  const [balances, summary, categories, recent, payables, receivables] = await Promise.all([
    supabase.from("account_balances").select("balance_cents").is("archived_at", null),
    supabase
      .from("monthly_summary")
      .select("month, type, status, category_id, total_cents")
      .gte("month", summaryStart)
      .lt("month", endExclusive),
    supabase.from("categories").select("id, name, color"),
    supabase
      .from("transactions")
      .select(
        "id, type, description, amount_cents, occurred_on, status, category:categories(name, color), account:accounts!transactions_account_id_user_id_fkey(name), destination:accounts!transactions_destination_account_id_user_id_fkey(name)",
      )
      .gte("occurred_on", start)
      .lt("occurred_on", endExclusive)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(LIST_LIMIT),
    pendingQuery("expense"),
    pendingQuery("income"),
  ]);

  for (const result of [balances, summary, categories, recent, payables, receivables]) {
    if (result.error) throw new Error(LOAD_ERROR);
  }

  const balanceRows = balances.data ?? [];
  return {
    balance: {
      totalCents: balanceRows.reduce((sum, row) => sum + (row.balance_cents ?? 0), 0),
      accountCount: balanceRows.length,
    },
    summaryRows: (summary.data ?? []).flatMap((row) => {
      const parsed = toSummaryRow(row);
      return parsed ? [parsed] : [];
    }),
    categories: categories.data ?? [],
    recent: (recent.data ?? []).map((row) => ({
      id: row.id,
      type: asTransactionKind(row.type),
      description: row.description,
      amountCents: row.amount_cents,
      occurredOn: row.occurred_on,
      status: asStatus(row.status),
      categoryName: row.category?.name ?? null,
      categoryColor: row.category?.color ?? null,
      accountName: row.account?.name ?? "",
      destinationAccountName: row.destination?.name ?? null,
    })),
    payables: toBills(payables.data ?? [], today),
    receivables: toBills(receivables.data ?? [], today),
    today,
  };
}

type PendingRow = {
  id: string;
  description: string;
  amount_cents: number;
  due_on: string | null;
  occurred_on: string;
  category: { name: string } | null;
};

function toBills(rows: readonly PendingRow[], today: string): BillsOverview {
  const items = rows
    .map((row) => {
      const dueOn = row.due_on ?? row.occurred_on;
      return {
        id: row.id,
        description: row.description,
        amountCents: row.amount_cents,
        dueOn,
        overdue: dueOn < today,
        categoryName: row.category?.name ?? null,
      };
    })
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.description.localeCompare(b.description));

  return {
    items: items.slice(0, LIST_LIMIT),
    count: items.length,
    totalCents: items.reduce((sum, item) => sum + item.amountCents, 0),
    overdueCount: items.filter((item) => item.overdue).length,
  };
}
