import "server-only";
import { formatDate } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";
import { centsToDecimal, number, text, toCsv, type CsvCell } from "./csv";

// Exportação dos dados do próprio usuário (P7): um JSON com tudo e uma
// planilha CSV das movimentações. As leituras passam pelo RLS, com a sessão de
// quem pediu, então só saem os dados dessa pessoa.

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const EXPORT_TABLES = [
  "profiles",
  "accounts",
  "categories",
  "transactions",
  "cards",
  "card_invoices",
  "card_purchases",
  "card_transactions",
  "import_batches",
  "financial_goals",
  "goal_contributions",
] as const;
type ExportTable = (typeof EXPORT_TABLES)[number];

/** A API devolve no máximo 1.000 linhas por vez; lê em páginas até o fim. */
const PAGE_SIZE = 1000;

async function readAll<T extends ExportTable>(
  supabase: ServerClient,
  table: T,
): Promise<Array<Tables<T>>> {
  const rows: Array<Tables<T>> = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Falha ao exportar ${table}`);
    rows.push(...(data as Array<Tables<T>>));
    if (data.length < PAGE_SIZE) return rows;
  }
}

export type UserExport = { [K in ExportTable]: Array<Tables<K>> };

export async function readUserExport(supabase: ServerClient): Promise<UserExport> {
  const result = {} as Record<ExportTable, unknown>;
  for (const table of EXPORT_TABLES) result[table] = await readAll(supabase, table);
  return result as UserExport;
}

export function exportJson(data: UserExport, email: string, now: Date): string {
  return JSON.stringify(
    {
      sobre: {
        aplicativo: "Finanças do Noia",
        formato: 1,
        exportado_em: now.toISOString(),
        email,
        observacoes: [
          "Valores em centavos (campos terminados em _cents): 125000 = R$ 1.250,00.",
          "Datas no formato AAAA-MM-DD; horários em UTC.",
          "Saldos, totais de fatura, limites e progresso de metas são calculados a partir destes dados.",
        ],
      },
      ...data,
    },
    null,
    2,
  );
}

const TRANSACTION_TYPES: Record<string, string> = {
  income: "Receita",
  expense: "Despesa",
  transfer: "Transferência",
  invoice_payment: "Pagamento de fatura",
};

const CARD_LINE_TYPES: Record<string, string> = {
  installment: "Compra no cartão",
  refund: "Estorno no cartão",
  fee: "Tarifa do cartão",
  interest: "Juros do cartão",
  adjustment: "Ajuste no cartão",
};

export const CSV_HEADER = [
  "Data",
  "Tipo",
  "Descrição",
  "Categoria",
  "Conta ou cartão",
  "Valor (R$)",
  "Situação",
  "Vencimento",
  "Pago em",
  "Observações",
];

/** Movimentações das contas e lançamentos dos cartões, por data. */
export function exportCsv(data: UserExport): string {
  const categories = new Map(data.categories.map((row) => [row.id, row.name]));
  const accounts = new Map(data.accounts.map((row) => [row.id, row.name]));
  const cards = new Map(data.cards.map((row) => [row.id, row.name]));
  const purchases = new Map(data.card_purchases.map((row) => [row.id, row]));
  const date = (value: string | null) => (value ? formatDate(value) : "");
  const rows: Array<{ sort: string; cells: CsvCell[] }> = [];

  for (const row of data.transactions) {
    const outgoing = row.type !== "income";
    const account = accounts.get(row.account_id) ?? "";
    const destination = row.destination_account_id
      ? (accounts.get(row.destination_account_id) ?? "")
      : "";
    rows.push({
      sort: `${row.occurred_on}|${row.created_at}`,
      cells: [
        number(date(row.occurred_on)),
        number(TRANSACTION_TYPES[row.type] ?? row.type),
        text(row.description),
        text(row.category_id ? categories.get(row.category_id) : ""),
        text(destination ? `${account} → ${destination}` : account),
        number(centsToDecimal(outgoing ? -row.amount_cents : row.amount_cents)),
        number(row.status === "paid" ? "Pago" : "Pendente"),
        number(date(row.due_on)),
        number(date(row.paid_on)),
        text(row.notes),
      ],
    });
  }

  for (const row of data.card_transactions) {
    const credit = row.kind === "refund" || row.direction === "credit";
    const purchase = row.purchase_id ? purchases.get(row.purchase_id) : undefined;
    const categoryId = row.category_id ?? purchase?.category_id ?? null;
    rows.push({
      sort: `${row.posted_on}|${row.created_at}`,
      cells: [
        number(date(row.posted_on)),
        number(CARD_LINE_TYPES[row.kind] ?? row.kind),
        text(row.description),
        text(categoryId ? categories.get(categoryId) : ""),
        text(cards.get(row.card_id)),
        number(centsToDecimal(credit ? row.amount_cents : -row.amount_cents)),
        number("Na fatura"),
        number(""),
        number(""),
        text(row.notes),
      ],
    });
  }

  rows.sort((a, b) => a.sort.localeCompare(b.sort));
  return toCsv(
    CSV_HEADER,
    rows.map((row) => row.cells),
  );
}
