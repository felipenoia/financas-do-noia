import "server-only";
import { monthRange, type MonthKey } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FlowType } from "./schemas";

// Leituras de movimentações. O RLS limita tudo ao dono da sessão.

const LOAD_ERROR = "Não foi possível carregar as movimentações. Tente novamente.";

/** Teto de linhas lidas por mês na lista (com aviso se for atingido). */
export const LIST_FETCH_LIMIT = 1000;

export type CategoryOption = {
  id: string;
  name: string;
  kind: FlowType;
  color: string;
  isDefault: boolean;
};

export type AccountOption = { id: string; name: string };

export type TransactionFormOptions = {
  categories: CategoryOption[];
  accounts: AccountOption[];
};

/** Contas ativas e categorias ativas, para os formulários de lançamento. */
export async function getTransactionFormOptions(): Promise<TransactionFormOptions> {
  const supabase = await createSupabaseServerClient();
  const [categories, accounts] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, kind, color, is_default")
      .is("archived_at", null)
      .order("name"),
    supabase.from("accounts").select("id, name").is("archived_at", null).order("created_at"),
  ]);
  if (categories.error || accounts.error) throw new Error(LOAD_ERROR);

  return {
    categories: categories.data.flatMap((row) =>
      row.kind === "income" || row.kind === "expense"
        ? [
            {
              id: row.id,
              name: row.name,
              kind: row.kind,
              color: row.color,
              isDefault: row.is_default,
            },
          ]
        : [],
    ),
    accounts: accounts.data,
  };
}

export type TransactionFilters = {
  month: MonthKey;
  type: FlowType | null;
  categoryId: string | null;
  accountId: string | null;
  status: "paid" | "pending" | null;
  search: string | null;
};

export type TransactionListItem = {
  id: string;
  type: FlowType;
  description: string;
  amountCents: number;
  occurredOn: string;
  dueOn: string | null;
  paidOn: string | null;
  status: "paid" | "pending";
  notes: string | null;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  accountId: string;
  accountName: string;
};

export type TransactionList = {
  items: TransactionListItem[];
  incomeCents: number;
  expenseCents: number;
  pendingCount: number;
  /** True quando o teto de linhas foi atingido e a lista pode estar incompleta. */
  truncated: boolean;
};

/** Escapa curingas do LIKE para a busca tratar o texto literalmente. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Receitas e despesas do mês com os filtros aplicados, mais os totais do filtro. */
export async function listTransactions(filters: TransactionFilters): Promise<TransactionList> {
  const supabase = await createSupabaseServerClient();
  const { start, endExclusive } = monthRange(filters.month);

  let query = supabase
    .from("transactions")
    .select(
      "id, type, description, amount_cents, occurred_on, due_on, paid_on, status, notes, category_id, account_id, category:categories(name, color), account:accounts!transactions_account_id_user_id_fkey(name)",
    )
    .in("type", filters.type ? [filters.type] : ["income", "expense"])
    .gte("occurred_on", start)
    .lt("occurred_on", endExclusive);

  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.accountId) query = query.eq("account_id", filters.accountId);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.search) query = query.ilike("description", `%${escapeLike(filters.search)}%`);

  const { data, error } = await query
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(LIST_FETCH_LIMIT + 1);
  if (error) throw new Error(LOAD_ERROR);

  const rows = data.slice(0, LIST_FETCH_LIMIT);
  const items = rows.flatMap((row): TransactionListItem[] => {
    if (row.type !== "income" && row.type !== "expense") return [];
    if (row.status !== "paid" && row.status !== "pending") return [];
    if (!row.category_id) return [];
    return [
      {
        id: row.id,
        type: row.type,
        description: row.description,
        amountCents: row.amount_cents,
        occurredOn: row.occurred_on,
        dueOn: row.due_on,
        paidOn: row.paid_on,
        status: row.status,
        notes: row.notes,
        categoryId: row.category_id,
        categoryName: row.category?.name ?? "",
        categoryColor: row.category?.color ?? "#A7B4AB",
        accountId: row.account_id,
        accountName: row.account?.name ?? "",
      },
    ];
  });

  return {
    items,
    incomeCents: items
      .filter((item) => item.type === "income")
      .reduce((sum, item) => sum + item.amountCents, 0),
    expenseCents: items
      .filter((item) => item.type === "expense")
      .reduce((sum, item) => sum + item.amountCents, 0),
    pendingCount: items.filter((item) => item.status === "pending").length,
    truncated: data.length > LIST_FETCH_LIMIT,
  };
}
