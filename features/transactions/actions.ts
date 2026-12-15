"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { todayIso } from "@/lib/dates";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { transactionIdSchema, transactionSchema, transferSchema } from "./schemas";

// Receitas e despesas. Toda escrita passa pelo RLS com a sessão do usuário;
// as FKs compostas (id, user_id) impedem usar conta ou categoria de outra
// pessoa, e o gatilho check_category_kind recusa categoria do tipo errado.

const FIELDS = [
  "id",
  "type",
  "amount",
  "description",
  "categoryId",
  "accountId",
  "occurredOn",
  "status",
  "dueOn",
  "paidOn",
  "notes",
] as const;

const NOT_FOUND = "Movimentação não encontrada. Ela pode ter sido excluída.";
const INVALID_REFERENCE = "Conta ou categoria inválida. Atualize a página e tente de novo.";
const INVALID_TRANSFER_ACCOUNT = "Conta inválida ou arquivada. Atualize a página e tente de novo.";

const TRANSFER_FIELDS = [
  "id",
  "amount",
  "description",
  "accountId",
  "destinationAccountId",
  "occurredOn",
  "notes",
] as const;

function revalidateFinancialPages() {
  revalidatePath("/painel");
  revalidatePath("/movimentacoes");
  // Saldos e extratos das contas (Fase 7).
  revalidatePath("/contas", "layout");
}

/** Mensagem amigável para erros do banco (nunca expõe detalhes internos). */
function databaseErrorMessage(code: string | undefined): string {
  if (code === "23503" || code === "23514") return INVALID_REFERENCE;
  return GENERIC_ERROR;
}

async function requireUserId() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return { supabase, userId: typeof userId === "string" ? userId : null };
}

/** Cria ou edita uma receita ou despesa (com id, edita). */
export async function saveTransactionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = Object.fromEntries(FIELDS.map((name) => [name, textField(formData, name)]));
  const parsed = transactionSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  let description = input.description;
  if (description === "") {
    const { data: category } = await supabase
      .from("categories")
      .select("name")
      .eq("id", input.categoryId)
      .maybeSingle();
    if (!category) return { status: "error", message: INVALID_REFERENCE, values };
    description = category.name;
  }

  const row = {
    type: input.type,
    amount_cents: input.amount,
    description,
    category_id: input.categoryId,
    account_id: input.accountId,
    occurred_on: input.occurredOn,
    status: input.status,
    due_on: input.dueOn,
    paid_on: input.paidOn,
    notes: input.notes,
  };

  if (input.id) {
    // Só receitas e despesas são editadas aqui. Marcar user_modified_at
    // preserva a edição caso a movimentação tenha vindo de importação.
    const { data, error } = await supabase
      .from("transactions")
      .update({ ...row, user_modified_at: new Date().toISOString() })
      .eq("id", input.id)
      .in("type", ["income", "expense"])
      .select("id");
    if (error) return { status: "error", message: databaseErrorMessage(error.code), values };
    if (!data || data.length === 0) return { status: "error", message: NOT_FOUND, values };
    revalidateFinancialPages();
    return { status: "success", message: "Alterações salvas." };
  }

  const { error } = await supabase.from("transactions").insert(row);
  if (error) return { status: "error", message: databaseErrorMessage(error.code), values };

  revalidateFinancialPages();
  return {
    status: "success",
    message: input.type === "expense" ? "Despesa registrada." : "Receita registrada.",
  };
}

/** Cria ou edita uma transferência entre contas (com id, edita). */
export async function saveTransferAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(
    TRANSFER_FIELDS.map((name) => [name, textField(formData, name)]),
  );
  const parsed = transferSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  // Sempre paga na data informada; os dois lados mudam juntos por ser uma linha só.
  const row = {
    type: "transfer",
    amount_cents: input.amount,
    description: input.description,
    account_id: input.accountId,
    destination_account_id: input.destinationAccountId,
    occurred_on: input.occurredOn,
    status: "paid",
    paid_on: input.occurredOn,
    notes: input.notes,
  } as const;

  const failure = (code: string | undefined): FormState => ({
    status: "error",
    message: code === "23503" || code === "23514" ? INVALID_TRANSFER_ACCOUNT : GENERIC_ERROR,
    values,
  });

  if (input.id) {
    const { data, error } = await supabase
      .from("transactions")
      .update({ ...row, user_modified_at: new Date().toISOString() })
      .eq("id", input.id)
      .eq("type", "transfer")
      .select("id");
    if (error) return failure(error.code);
    if (!data || data.length === 0) return { status: "error", message: NOT_FOUND, values };
    revalidateFinancialPages();
    return { status: "success", message: "Alterações salvas." };
  }

  const { error } = await supabase.from("transactions").insert(row);
  if (error) return failure(error.code);

  revalidateFinancialPages();
  return { status: "success", message: "Transferência registrada." };
}

export type SimpleActionResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Exclui uma receita, despesa ou transferência (os dois lados somem juntos).
 * A confirmação é pedida na interface.
 */
export async function deleteTransactionAction(id: string): Promise<SimpleActionResult> {
  const parsed = transactionIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", parsed.data)
    .in("type", ["income", "expense", "transfer"])
    .select("id");
  if (error) return { ok: false, message: GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateFinancialPages();
  return { ok: true, message: "Movimentação excluída." };
}

/** Marca uma pendência como paga (ou recebida) hoje, no fuso de São Paulo. */
export async function markAsPaidAction(id: string): Promise<SimpleActionResult> {
  const parsed = transactionIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("transactions")
    .update({ status: "paid", paid_on: todayIso(), user_modified_at: new Date().toISOString() })
    .eq("id", parsed.data)
    .eq("status", "pending")
    .in("type", ["income", "expense"])
    .select("id, type");
  if (error) return { ok: false, message: GENERIC_ERROR };
  const updated = data?.[0];
  if (!updated) return { ok: false, message: NOT_FOUND };

  revalidateFinancialPages();
  return {
    ok: true,
    message: updated.type === "income" ? "Marcada como recebida." : "Marcada como paga.",
  };
}
