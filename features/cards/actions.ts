"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cardIdSchema, cardSchema } from "./schemas";

// Cartões de crédito (Fase 10). Toda escrita passa pelo RLS com a sessão do
// usuário; a chave estrangeira composta (conta, dono) recusa conta alheia.

const FIELDS = [
  "id",
  "name",
  "brand",
  "limit",
  "closingDay",
  "dueDay",
  "paymentAccountId",
] as const;
const NOT_FOUND = "Cartão não encontrado. Ele pode ter sido excluído.";
const HAS_HISTORY =
  "Este cartão tem compras ou faturas e não pode ser excluído. Arquive o cartão para tirá-lo das listas.";
const ACCOUNT_NOT_FOUND = "Conta não encontrada. Escolha uma conta da lista.";

export type CardActionResult = { ok: boolean; message: string };

function revalidateCardPages() {
  revalidatePath("/cartoes", "layout");
  revalidatePath("/painel");
}

async function requireUserId() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return { supabase, userId: typeof userId === "string" ? userId : null };
}

/** Cadastra um cartão ou, com id, edita o cartão existente. */
export async function saveCardAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(FIELDS.map((name) => [name, textField(formData, name)]));
  const parsed = cardSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const row = {
    name: input.name,
    brand: input.brand,
    limit_cents: input.limit,
    closing_day: input.closingDay,
    due_day: input.dueDay,
    payment_account_id: input.paymentAccountId,
  };

  const result = input.id
    ? await supabase.from("cards").update(row).eq("id", input.id).select("id")
    : await supabase.from("cards").insert(row).select("id");
  if (result.error) {
    // 23503: a conta de pagamento não existe para este usuário.
    const message = result.error.code === "23503" ? ACCOUNT_NOT_FOUND : GENERIC_ERROR;
    return { status: "error", message, values };
  }
  if (!result.data || result.data.length === 0) {
    return { status: "error", message: NOT_FOUND, values };
  }

  revalidateCardPages();
  return {
    status: "success",
    message: input.id ? "Cartão atualizado." : `Cartão "${input.name}" cadastrado.`,
  };
}

/** Arquiva (tira das listas de escolha) ou reativa um cartão. */
export async function setCardArchivedAction(
  id: string,
  archived: boolean,
): Promise<CardActionResult> {
  const parsed = cardIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("cards")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, message: GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateCardPages();
  return { ok: true, message: archived ? "Cartão arquivado." : "Cartão reativado." };
}

/** Exclui um cartão sem histórico. Com faturas ou compras, o banco recusa. */
export async function deleteCardAction(id: string): Promise<CardActionResult> {
  const parsed = cardIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase.from("cards").delete().eq("id", parsed.data).select("id");
  if (error) return { ok: false, message: error.code === "23503" ? HAS_HISTORY : GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateCardPages();
  return { ok: true, message: "Cartão excluído." };
}
