import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ACCOUNT_TYPES, type AccountType } from "./schemas";

const LOAD_ERROR = "Não foi possível carregar as contas.";

export type AccountRow = {
  id: string;
  name: string;
  bankName: string | null;
  type: AccountType;
  initialBalanceCents: number;
  initialBalanceDate: string;
  /** Saldo atual pela view account_balances (P1, P2). */
  balanceCents: number;
  archived: boolean;
};

function asAccountType(value: string): AccountType {
  return (ACCOUNT_TYPES as readonly string[]).includes(value) ? (value as AccountType) : "other";
}

type BalanceRow = {
  account_id: string;
  name: string;
  bank_name: string | null;
  type: string;
  initial_balance_cents: number;
  initial_balance_date: string;
  balance_cents: number | null;
  archived_at: string | null;
};

const BALANCE_COLUMNS =
  "account_id, name, bank_name, type, initial_balance_cents, initial_balance_date, balance_cents, archived_at";

function toAccountRow(row: BalanceRow): AccountRow {
  return {
    id: row.account_id,
    name: row.name,
    bankName: row.bank_name,
    type: asAccountType(row.type),
    initialBalanceCents: row.initial_balance_cents,
    // A view sempre calcula o saldo; o null vem só da tipagem gerada para views.
    balanceCents: row.balance_cents ?? row.initial_balance_cents,
    initialBalanceDate: row.initial_balance_date,
    archived: row.archived_at !== null,
  };
}

/** Todas as contas do usuário com o saldo atual, ativas e arquivadas. */
export async function listAccountsWithBalances(): Promise<AccountRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("account_balances")
    .select(BALANCE_COLUMNS)
    .order("name");
  if (error) throw new Error(LOAD_ERROR);
  return data.map(toAccountRow);
}

/** Uma conta com o saldo atual, ou null se não existir (ou for de outra pessoa). */
export async function getAccount(id: string): Promise<AccountRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("account_balances")
    .select(BALANCE_COLUMNS)
    .eq("account_id", id)
    .maybeSingle();
  if (error) throw new Error(LOAD_ERROR);
  return data ? toAccountRow(data) : null;
}
