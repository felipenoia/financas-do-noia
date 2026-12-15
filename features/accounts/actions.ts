"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { accountIdSchema, accountSchema } from "./schemas";

// Contas bancárias (Fase 7). Toda escrita passa pelo RLS com a sessão do
// usuário: um id de outra pessoa simplesmente não encontra nenhuma linha.

const FIELDS = ["id", "name", "bankName", "type", "initialBalance", "initialBalanceDate"] as const;
const NOT_FOUND = "Conta não encontrada. Ela pode ter sido excluída.";
const HAS_HISTORY =
  "Esta conta tem movimentações e não pode ser excluída. Arquive a conta para tirá-la das listas.";

export type AccountActionResult = { ok: boolean; message: string };

function revalidateAccountPages() {
  revalidatePath("/contas", "layout");
  revalidatePath("/painel");
  revalidatePath("/movimentacoes");
}

async function requireUserId() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return { supabase, userId: typeof userId === "string" ? userId : null };
}

/** Cadastra uma conta ou, com id, edita a conta existente. */
export async function saveAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(FIELDS.map((name) => [name, textField(formData, name)]));
  const parsed = accountSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const row = {
    name: input.name,
    bank_name: input.bankName,
    type: input.type,
    initial_balance_cents: input.initialBalance,
    initial_balance_date: input.initialBalanceDate,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from("accounts")
      .update(row)
      .eq("id", input.id)
      .select("id");
    if (error) return { status: "error", message: GENERIC_ERROR, values };
    if (!data || data.length === 0) return { status: "error", message: NOT_FOUND, values };
    revalidateAccountPages();
    return { status: "success", message: "Conta atualizada." };
  }

  const { error } = await supabase.from("accounts").insert(row);
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  revalidateAccountPages();
  return { status: "success", message: `Conta "${input.name}" cadastrada.` };
}

/** Arquiva (tira das listas de escolha) ou desarquiva uma conta. */
export async function setAccountArchivedAction(
  id: string,
  archived: boolean,
): Promise<AccountActionResult> {
  const parsed = accountIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("accounts")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, message: GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateAccountPages();
  return { ok: true, message: archived ? "Conta arquivada." : "Conta reativada." };
}

/**
 * Exclui uma conta sem movimentações. Com histórico, a chave estrangeira do
 * banco recusa a exclusão e o caminho é arquivar.
 */
export async function deleteAccountAction(id: string): Promise<AccountActionResult> {
  const parsed = accountIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("accounts")
    .delete()
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, message: error.code === "23503" ? HAS_HISTORY : GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateAccountPages();
  return { ok: true, message: "Conta excluída." };
}
