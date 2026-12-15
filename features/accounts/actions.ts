"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createAccountSchema } from "./schemas";

/**
 * Cadastro de conta (decisão D-38: versão mínima na Fase 6; edição,
 * arquivamento, saldo por conta e transferências ficam para a Fase 7).
 */
export async function createAccountAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    name: textField(formData, "name"),
    bankName: textField(formData, "bankName"),
    type: textField(formData, "type"),
    initialBalance: textField(formData, "initialBalance"),
    initialBalanceDate: textField(formData, "initialBalanceDate"),
  };
  const parsed = createAccountSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (typeof claims?.claims.sub !== "string") {
    return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };
  }

  const { error } = await supabase.from("accounts").insert({
    name: parsed.data.name,
    bank_name: parsed.data.bankName,
    type: parsed.data.type,
    initial_balance_cents: parsed.data.initialBalance,
    initial_balance_date: parsed.data.initialBalanceDate,
  });
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  revalidatePath("/contas");
  revalidatePath("/painel");
  revalidatePath("/movimentacoes");
  return { status: "success", message: `Conta "${parsed.data.name}" cadastrada.` };
}
