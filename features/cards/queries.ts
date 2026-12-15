import "server-only";
import { monthKeyOf, type MonthKey } from "@/lib/dates";
import { asInvoiceStatus, type InvoiceSummary } from "./invoices";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const LOAD_ERROR = "Não foi possível carregar os cartões.";

export type CardRow = {
  id: string;
  name: string;
  brand: string | null;
  limitCents: number;
  closingDay: number;
  dueDay: number;
  paymentAccountId: string | null;
  paymentAccountName: string | null;
  archived: boolean;
};

const COLUMNS =
  "id, name, brand, limit_cents, closing_day, due_day, payment_account_id, archived_at, account:accounts!cards_payment_account_id_user_id_fkey(name)";

type RawCard = {
  id: string;
  name: string;
  brand: string | null;
  limit_cents: number;
  closing_day: number;
  due_day: number;
  payment_account_id: string | null;
  archived_at: string | null;
  account: { name: string } | null;
};

function toCardRow(row: RawCard): CardRow {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    limitCents: row.limit_cents,
    closingDay: row.closing_day,
    dueDay: row.due_day,
    paymentAccountId: row.payment_account_id,
    paymentAccountName: row.account?.name ?? null,
    archived: row.archived_at !== null,
  };
}

/** Todos os cartões do usuário, ativos e arquivados. */
export async function listCards(): Promise<CardRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("cards").select(COLUMNS).order("name");
  if (error) throw new Error(LOAD_ERROR);
  return data.map(toCardRow);
}

/** Um cartão, ou null se não existir (ou for de outra pessoa). */
export async function getCard(id: string): Promise<CardRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("cards").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(LOAD_ERROR);
  return data ? toCardRow(data) : null;
}

export type PaymentAccount = { id: string; name: string; archived: boolean };

/** Contas que podem pagar a fatura (as arquivadas só aparecem se já escolhidas). */
export async function listPaymentAccounts(): Promise<PaymentAccount[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("accounts")
    .select("id, name, archived_at")
    .order("name");
  if (error) throw new Error(LOAD_ERROR);
  return data.map((row) => ({ id: row.id, name: row.name, archived: row.archived_at !== null }));
}

// ---------------------------------------------------------------------------
// Faturas, lançamentos e pagamentos
// ---------------------------------------------------------------------------

export type CardLimit = { limitCents: number; usedCents: number; availableCents: number };

export async function getCardLimit(cardId: string): Promise<CardLimit | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("card_limits")
    .select("limit_cents, used_cents, available_cents")
    .eq("card_id", cardId)
    .maybeSingle();
  if (error) throw new Error(LOAD_ERROR);
  if (!data) return null;
  return {
    limitCents: data.limit_cents ?? 0,
    usedCents: data.used_cents ?? 0,
    availableCents: data.available_cents ?? 0,
  };
}

/** Todas as faturas gravadas do cartão, da mais antiga para a mais nova. */
export async function listInvoices(cardId: string): Promise<InvoiceSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("invoice_totals")
    .select(
      "invoice_id, reference_month, closing_date, due_date, charges_cents, payments_cents, previous_balance_cents, total_due_cents, open_cents, status",
    )
    .eq("card_id", cardId)
    .order("reference_month");
  if (error) throw new Error(LOAD_ERROR);
  return data.flatMap((row) =>
    row.reference_month && row.closing_date && row.due_date
      ? [
          {
            id: row.invoice_id,
            referenceMonth: monthKeyOf(row.reference_month),
            closingDate: row.closing_date,
            dueDate: row.due_date,
            chargesCents: row.charges_cents ?? 0,
            paymentsCents: row.payments_cents ?? 0,
            previousBalanceCents: row.previous_balance_cents ?? 0,
            totalDueCents: row.total_due_cents ?? 0,
            openCents: row.open_cents ?? 0,
            status: asInvoiceStatus(row.status),
          },
        ]
      : [],
  );
}

/** Mês da fatura que recebe um lançamento feito hoje (ou na data dada). */
export async function currentInvoiceMonth(cardId: string, date: string): Promise<MonthKey> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("card_reference_month_for", {
    p_card_id: cardId,
    p_date: date,
  });
  if (error || !data) throw new Error(LOAD_ERROR);
  return monthKeyOf(data);
}

/** Datas padrão de uma fatura que ainda não existe (P4). */
export async function defaultInvoiceDates(
  card: CardRow,
  month: MonthKey,
): Promise<{ closingDate: string; dueDate: string }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("invoice_default_dates", {
    p_closing_day: card.closingDay,
    p_due_day: card.dueDay,
    p_reference_month: `${month}-01`,
  });
  const row = data?.[0];
  if (error || !row) throw new Error(LOAD_ERROR);
  return { closingDate: row.closing_date, dueDate: row.due_date };
}

export type InvoiceLine = {
  id: string;
  kind: "installment" | "refund" | "fee" | "interest" | "adjustment";
  direction: "debit" | "credit" | null;
  /** Valor com sinal: positivo aumenta a fatura, negativo reduz. */
  signedCents: number;
  amountCents: number;
  postedOn: string;
  description: string;
  notes: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  purchaseId: string | null;
  installmentNumber: number | null;
  installmentCount: number | null;
  purchaseCancelled: boolean;
};

const LINE_KINDS = ["installment", "refund", "fee", "interest", "adjustment"] as const;

export async function listInvoiceLines(invoiceId: string): Promise<InvoiceLine[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("card_transactions")
    .select(
      "id, kind, direction, amount_cents, posted_on, description, notes, category_id, installment_number, purchase_id, category:categories(name, color), purchase:card_purchases(installment_count, status)",
    )
    .eq("invoice_id", invoiceId)
    .order("posted_on")
    .order("created_at");
  if (error) throw new Error(LOAD_ERROR);
  return data.map((row) => {
    const kind = (LINE_KINDS as readonly string[]).includes(row.kind)
      ? (row.kind as InvoiceLine["kind"])
      : "adjustment";
    const direction =
      row.direction === "debit" || row.direction === "credit" ? row.direction : null;
    const reduces = kind === "refund" || (kind === "adjustment" && direction === "credit");
    return {
      id: row.id,
      kind,
      direction,
      amountCents: row.amount_cents,
      signedCents: reduces ? -row.amount_cents : row.amount_cents,
      postedOn: row.posted_on,
      description: row.description,
      notes: row.notes,
      categoryId: row.category_id,
      categoryName: row.category?.name ?? null,
      categoryColor: row.category?.color ?? null,
      purchaseId: row.purchase_id,
      installmentNumber: row.installment_number,
      installmentCount: row.purchase?.installment_count ?? null,
      purchaseCancelled: row.purchase?.status === "cancelled",
    };
  });
}

export type InvoicePayment = {
  id: string;
  amountCents: number;
  paidOn: string;
  accountName: string;
};

export async function listInvoicePayments(invoiceId: string): Promise<InvoicePayment[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("transactions")
    .select(
      "id, amount_cents, paid_on, occurred_on, account:accounts!transactions_account_id_user_id_fkey(name)",
    )
    .eq("type", "invoice_payment")
    .eq("card_invoice_id", invoiceId)
    .order("occurred_on");
  if (error) throw new Error(LOAD_ERROR);
  return data.map((row) => ({
    id: row.id,
    amountCents: row.amount_cents,
    paidOn: row.paid_on ?? row.occurred_on,
    accountName: row.account?.name ?? "",
  }));
}

export type PurchaseRow = {
  id: string;
  cardId: string;
  categoryId: string;
  description: string;
  purchaseDate: string;
  totalCents: number;
  installmentCount: number;
  notes: string | null;
  cancelled: boolean;
};

export async function getPurchase(id: string): Promise<PurchaseRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("card_purchases")
    .select(
      "id, card_id, category_id, description, purchase_date, total_cents, installment_count, notes, status",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(LOAD_ERROR);
  if (!data) return null;
  return {
    id: data.id,
    cardId: data.card_id,
    categoryId: data.category_id,
    description: data.description,
    purchaseDate: data.purchase_date,
    totalCents: data.total_cents,
    installmentCount: data.installment_count,
    notes: data.notes,
    cancelled: data.status === "cancelled",
  };
}

export type ExpenseCategory = { id: string; name: string; archived: boolean };

/** Categorias de despesa, para compras e lançamentos do cartão. */
export async function listExpenseCategories(): Promise<ExpenseCategory[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, archived_at")
    .eq("kind", "expense")
    .order("name");
  if (error) throw new Error(LOAD_ERROR);
  return data.map((row) => ({ id: row.id, name: row.name, archived: row.archived_at !== null }));
}

export type PurchaseWithLock = PurchaseRow & {
  /** Alguma parcela já está em fatura fechada: valor, parcelas e data não mudam (R6). */
  locked: boolean;
};

/** Compras das parcelas de uma fatura, com a trava de fatura fechada. */
export async function listPurchasesByIds(
  ids: readonly string[],
  today: string,
): Promise<Map<string, PurchaseWithLock>> {
  const result = new Map<string, PurchaseWithLock>();
  if (ids.length === 0) return result;
  const supabase = await createSupabaseServerClient();
  const [purchases, installments] = await Promise.all([
    supabase
      .from("card_purchases")
      .select(
        "id, card_id, category_id, description, purchase_date, total_cents, installment_count, notes, status",
      )
      .in("id", [...ids]),
    supabase
      .from("card_transactions")
      .select("purchase_id, invoice:card_invoices(closing_date)")
      .in("purchase_id", [...ids]),
  ]);
  if (purchases.error || installments.error) throw new Error(LOAD_ERROR);
  const locked = new Set(
    installments.data.flatMap((row) =>
      row.purchase_id && row.invoice && row.invoice.closing_date <= today ? [row.purchase_id] : [],
    ),
  );
  for (const data of purchases.data) {
    result.set(data.id, {
      id: data.id,
      cardId: data.card_id,
      categoryId: data.category_id,
      description: data.description,
      purchaseDate: data.purchase_date,
      totalCents: data.total_cents,
      installmentCount: data.installment_count,
      notes: data.notes,
      cancelled: data.status === "cancelled",
      locked: locked.has(data.id),
    });
  }
  return result;
}
