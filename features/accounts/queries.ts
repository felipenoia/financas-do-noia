import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ACCOUNT_TYPES, type AccountType } from "./schemas";

export type AccountRow = {
  id: string;
  name: string;
  bankName: string | null;
  type: AccountType;
  initialBalanceCents: number;
  initialBalanceDate: string;
};

function asAccountType(value: string): AccountType {
  return (ACCOUNT_TYPES as readonly string[]).includes(value) ? (value as AccountType) : "other";
}

/** Contas ativas do usuário, na ordem de cadastro. */
export async function listAccounts(): Promise<AccountRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("accounts")
    .select("id, name, bank_name, type, initial_balance_cents, initial_balance_date")
    .is("archived_at", null)
    .order("created_at");
  if (error) throw new Error("Não foi possível carregar as contas.");
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    bankName: row.bank_name,
    type: asAccountType(row.type),
    initialBalanceCents: row.initial_balance_cents,
    initialBalanceDate: row.initial_balance_date,
  }));
}
