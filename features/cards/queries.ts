import "server-only";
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
