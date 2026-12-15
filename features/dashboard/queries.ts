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
  /** Fatura de cartão: link para a fatura no cartão. */
  href: string | null;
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

  const [balances, summary, categories, recent, payables, receivables, invoices, cards] =
    await Promise.all([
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
      // Faturas já fechadas: a mais recente de cada cartão traz o saldo levado (F1).
      supabase
        .from("invoice_totals")
        .select("invoice_id, card_id, reference_month, due_date, open_cents")
        .lte("closing_date", today),
      supabase.from("cards").select("id, name"),
    ]);

  for (const result of [
    balances,
    summary,
    categories,
    recent,
    payables,
    receivables,
    invoices,
    cards,
  ]) {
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
    payables: toBills(
      [
        ...(payables.data ?? []).map(pendingToBill),
        ...invoiceBills(invoices.data ?? [], cards.data ?? [], endExclusive),
      ],
      today,
    ),
    receivables: toBills((receivables.data ?? []).map(pendingToBill), today),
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

type BillInput = Omit<BillItem, "overdue">;

function pendingToBill(row: PendingRow): BillInput {
  return {
    id: row.id,
    description: row.description,
    amountCents: row.amount_cents,
    dueOn: row.due_on ?? row.occurred_on,
    categoryName: row.category?.name ?? null,
    href: null,
  };
}

type InvoiceRow = {
  invoice_id: string | null;
  card_id: string | null;
  reference_month: string | null;
  due_date: string | null;
  open_cents: number | null;
};

/**
 * Faturas a pagar (F1): para cada cartão, só a fatura fechada mais recente,
 * porque o valor em aberto dela já inclui o saldo das anteriores. Entra se
 * ainda houver valor em aberto e vencer até o fim do mês escolhido.
 */
function invoiceBills(
  rows: readonly InvoiceRow[],
  cards: readonly { id: string; name: string }[],
  endExclusive: string,
): BillInput[] {
  const latest = new Map<string, InvoiceRow>();
  for (const row of rows) {
    if (!row.card_id || !row.reference_month) continue;
    const current = latest.get(row.card_id);
    if (!current?.reference_month || current.reference_month < row.reference_month) {
      latest.set(row.card_id, row);
    }
  }
  const names = new Map(cards.map((card) => [card.id, card.name]));
  return [...latest.values()].flatMap((row) =>
    row.invoice_id &&
    row.card_id &&
    row.reference_month &&
    row.due_date &&
    (row.open_cents ?? 0) > 0 &&
    row.due_date < endExclusive
      ? [
          {
            id: row.invoice_id,
            description: `Fatura ${names.get(row.card_id) ?? "do cartão"}`,
            amountCents: row.open_cents ?? 0,
            dueOn: row.due_date,
            categoryName: null,
            href: `/cartoes/${row.card_id}?fatura=${row.reference_month.slice(0, 7)}`,
          },
        ]
      : [],
  );
}

function toBills(inputs: readonly BillInput[], today: string): BillsOverview {
  const items = inputs
    .map((input) => ({ ...input, overdue: input.dueOn < today }))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.description.localeCompare(b.description));

  return {
    items: items.slice(0, LIST_LIMIT),
    count: items.length,
    totalCents: items.reduce((sum, item) => sum + item.amountCents, 0),
    overdueCount: items.filter((item) => item.overdue).length,
  };
}
