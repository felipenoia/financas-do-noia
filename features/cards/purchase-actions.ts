"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  cardEntrySchema,
  cardIdSchema,
  invoiceDatesSchema,
  invoicePaymentSchema,
  purchaseSchema,
} from "./schemas";

// Compras, outros lançamentos, pagamentos e datas de fatura (Fase 10). As
// regras (parcelas, fatura fechada, pagamento até o em aberto) estão no
// banco; aqui só validamos a entrada e traduzimos as recusas.

export type CardActionResult = { ok: boolean; message: string };

/** Mensagens escritas pelas funções e gatilhos do banco, seguras para a tela. */
const DATABASE_MESSAGES = [
  "Há parcelas em fatura fechada. Cancele as parcelas restantes e registre um estorno ou ajuste.",
  "Lançamento de fatura fechada não pode ser excluído. Registre um estorno ou ajuste.",
  "Lançamento de fatura fechada só muda descrição, categoria e observações.",
  "Só a fatura aberta pode ter as datas alteradas.",
  "O novo fechamento precisa ser depois de hoje.",
  "Cartão arquivado não recebe novos lançamentos.",
  "O pagamento é maior que o valor em aberto da fatura.",
  "Compra cancelada não pode ser alterada.",
  "Compra não encontrada ou já cancelada.",
  "Compra não encontrada.",
  "Cartão não encontrado.",
  "Fatura não encontrada.",
];

function databaseMessage(error: { message: string; code?: string } | null): string {
  if (!error) return GENERIC_ERROR;
  if (DATABASE_MESSAGES.includes(error.message)) return error.message;
  if (error.message === "A conta está arquivada") return "A conta escolhida está arquivada.";
  if (error.code === "23503") return "Cartão, conta ou categoria não encontrados.";
  return GENERIC_ERROR;
}

function revalidateCards() {
  revalidatePath("/cartoes", "layout");
  revalidatePath("/painel");
  revalidatePath("/relatorios");
  revalidatePath("/contas", "layout");
}

async function session() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return { supabase, signedIn: typeof userId === "string" };
}

function readValues(formData: FormData, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(fields.map((name) => [name, textField(formData, name)]));
}

const PURCHASE_FIELDS = [
  "id",
  "cardId",
  "amount",
  "installments",
  "description",
  "categoryId",
  "purchaseDate",
  "notes",
] as const;

/** Registra uma compra (à vista ou parcelada) ou altera uma existente (R6). */
export async function savePurchaseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = readValues(formData, PURCHASE_FIELDS);
  const parsed = purchaseSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, signedIn } = await session();
  if (!signedIn) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  // Descrição vazia vira o nome da categoria, como no lançamento rápido.
  let description = input.description;
  if (description === "") {
    const { data } = await supabase
      .from("categories")
      .select("name")
      .eq("id", input.categoryId)
      .maybeSingle();
    description = data?.name ?? "Compra";
  }

  const args = {
    p_card_id: input.cardId,
    p_category_id: input.categoryId,
    p_description: description,
    p_purchase_date: input.purchaseDate,
    p_total_cents: input.amount,
    p_installment_count: input.installments,
    ...(input.notes ? { p_notes: input.notes } : {}),
  };
  const { error } = input.id
    ? await supabase.rpc("update_card_purchase", { p_purchase_id: input.id, ...args })
    : await supabase.rpc("create_card_purchase", args);
  if (error) return { status: "error", message: databaseMessage(error), values };

  revalidateCards();
  const parcels = input.installments === 1 ? "à vista" : `em ${input.installments}x`;
  return {
    status: "success",
    message: input.id ? "Compra atualizada." : `Compra "${description}" registrada ${parcels}.`,
  };
}

/** Cancela a compra: parcelas de faturas abertas saem, as de fechadas ficam. */
export async function cancelPurchaseAction(purchaseId: string): Promise<CardActionResult> {
  const parsed = cardIdSchema.safeParse(purchaseId);
  if (!parsed.success) return { ok: false, message: "Compra não encontrada." };
  const { supabase, signedIn } = await session();
  if (!signedIn) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase.rpc("cancel_card_purchase", {
    p_purchase_id: parsed.data,
  });
  if (error) return { ok: false, message: databaseMessage(error) };
  const result = data?.[0];
  revalidateCards();
  const kept = result?.kept ?? 0;
  return {
    ok: true,
    message:
      kept > 0
        ? `Compra cancelada. ${kept === 1 ? "1 parcela já cobrada ficou" : `${kept} parcelas já cobradas ficaram`} na fatura; registre o estorno quando aparecer.`
        : "Compra cancelada.",
  };
}

/** Exclui uma compra lançada por engano (só sem parcela em fatura fechada). */
export async function deletePurchaseAction(purchaseId: string): Promise<CardActionResult> {
  const parsed = cardIdSchema.safeParse(purchaseId);
  if (!parsed.success) return { ok: false, message: "Compra não encontrada." };
  const { supabase, signedIn } = await session();
  if (!signedIn) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { error } = await supabase.rpc("delete_card_purchase", { p_purchase_id: parsed.data });
  if (error) return { ok: false, message: databaseMessage(error) };
  revalidateCards();
  return { ok: true, message: "Compra excluída." };
}

const ENTRY_FIELDS = [
  "id",
  "cardId",
  "kind",
  "amount",
  "description",
  "categoryId",
  "postedOn",
  "notes",
] as const;

/** Estorno, tarifa, juros ou ajuste: entra na fatura da data informada. */
export async function saveCardEntryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readValues(formData, ENTRY_FIELDS);
  const parsed = cardEntrySchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, signedIn } = await session();
  if (!signedIn) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const { data: month, error: monthError } = await supabase.rpc("card_reference_month_for", {
    p_card_id: input.cardId,
    p_date: input.postedOn,
  });
  if (monthError || !month)
    return { status: "error", message: databaseMessage(monthError), values };
  const { data: invoiceId, error: invoiceError } = await supabase.rpc("ensure_card_invoice", {
    p_card_id: input.cardId,
    p_reference_month: month,
  });
  if (invoiceError || !invoiceId) {
    return { status: "error", message: databaseMessage(invoiceError), values };
  }

  const isAdjustment = input.kind === "adjustment_debit" || input.kind === "adjustment_credit";
  const row = {
    card_id: input.cardId,
    invoice_id: invoiceId,
    kind: isAdjustment ? "adjustment" : input.kind,
    direction: isAdjustment ? (input.kind === "adjustment_debit" ? "debit" : "credit") : null,
    amount_cents: input.amount,
    posted_on: input.postedOn,
    category_id: input.categoryId,
    description: input.description === "" ? labelFor(input.kind) : input.description,
    notes: input.notes,
  };

  const { data, error } = input.id
    ? await supabase
        .from("card_transactions")
        .update(row)
        .eq("id", input.id)
        .neq("kind", "installment")
        .select("id")
    : await supabase.from("card_transactions").insert(row).select("id");
  if (error) return { status: "error", message: databaseMessage(error), values };
  if (!data || data.length === 0) {
    return { status: "error", message: "Lançamento não encontrado.", values };
  }

  revalidateCards();
  return {
    status: "success",
    message: input.id ? "Lançamento atualizado." : "Lançamento registrado.",
  };
}

function labelFor(kind: string): string {
  switch (kind) {
    case "refund":
      return "Estorno";
    case "fee":
      return "Tarifa";
    case "interest":
      return "Juros";
    default:
      return "Ajuste";
  }
}

/** Exclui estorno, tarifa, juros ou ajuste de fatura aberta. */
export async function deleteCardEntryAction(entryId: string): Promise<CardActionResult> {
  const parsed = cardIdSchema.safeParse(entryId);
  if (!parsed.success) return { ok: false, message: "Lançamento não encontrado." };
  const { supabase, signedIn } = await session();
  if (!signedIn) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("card_transactions")
    .delete()
    .eq("id", parsed.data)
    .neq("kind", "installment")
    .select("id");
  if (error) return { ok: false, message: databaseMessage(error) };
  if (!data || data.length === 0) return { ok: false, message: "Lançamento não encontrado." };
  revalidateCards();
  return { ok: true, message: "Lançamento excluído." };
}

const PAYMENT_FIELDS = ["invoiceId", "accountId", "amount", "paidOn"] as const;

/** Registra o pagamento da fatura pela conta escolhida (não é despesa: R2). */
export async function payInvoiceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = readValues(formData, PAYMENT_FIELDS);
  const parsed = invoicePaymentSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, signedIn } = await session();
  if (!signedIn) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const { error } = await supabase.from("transactions").insert({
    type: "invoice_payment",
    account_id: input.accountId,
    card_invoice_id: input.invoiceId,
    amount_cents: input.amount,
    description: "Pagamento de fatura",
    occurred_on: input.paidOn,
    status: "paid",
    paid_on: input.paidOn,
  });
  if (error) return { status: "error", message: databaseMessage(error), values };

  revalidateCards();
  revalidatePath("/movimentacoes");
  return { status: "success", message: "Pagamento registrado." };
}

/** Exclui um pagamento: a fatura volta a ter o valor em aberto. */
export async function deleteInvoicePaymentAction(paymentId: string): Promise<CardActionResult> {
  const parsed = cardIdSchema.safeParse(paymentId);
  if (!parsed.success) return { ok: false, message: "Pagamento não encontrado." };
  const { supabase, signedIn } = await session();
  if (!signedIn) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", parsed.data)
    .eq("type", "invoice_payment")
    .select("id");
  if (error) return { ok: false, message: databaseMessage(error) };
  if (!data || data.length === 0) return { ok: false, message: "Pagamento não encontrado." };
  revalidateCards();
  revalidatePath("/movimentacoes");
  return { ok: true, message: "Pagamento excluído." };
}

const DATES_FIELDS = ["invoiceId", "closingDate", "dueDate"] as const;

/** Corrige fechamento e vencimento da fatura aberta (P4). */
export async function saveInvoiceDatesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readValues(formData, DATES_FIELDS);
  const parsed = invoiceDatesSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, signedIn } = await session();
  if (!signedIn) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const { data, error } = await supabase
    .from("card_invoices")
    .update({ closing_date: input.closingDate, due_date: input.dueDate })
    .eq("id", input.invoiceId)
    .select("id");
  if (error) {
    const message =
      error.code === "23514" && !DATABASE_MESSAGES.includes(error.message)
        ? "O vencimento precisa ser depois do fechamento."
        : databaseMessage(error);
    return { status: "error", message, values };
  }
  if (!data || data.length === 0) {
    return { status: "error", message: "Fatura não encontrada.", values };
  }
  revalidateCards();
  return { status: "success", message: "Datas da fatura atualizadas." };
}
