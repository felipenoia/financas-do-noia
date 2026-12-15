"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { formatCents } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { contributionSchema, goalIdSchema, goalSchema } from "./schemas";

// Metas financeiras (Fase 11). Toda escrita passa pelo RLS com a sessão do
// usuário. As regras de saldo (R1) e de meta arquivada (F2) estão no banco;
// aqui só traduzimos as mensagens.

const GOAL_FIELDS = ["id", "name", "amount", "deadline"] as const;
const CONTRIBUTION_FIELDS = ["id", "goalId", "kind", "amount", "occurredOn", "notes"] as const;

const NOT_FOUND = "Meta não encontrada. Ela pode ter sido excluída.";
const CONTRIBUTION_NOT_FOUND = "Movimento não encontrado. Ele pode ter sido excluído.";
const HAS_HISTORY =
  "Esta meta tem aportes e não pode ser excluída. Arquive a meta para tirá-la da lista.";

/** Mensagens dos gatilhos do banco que podem ir para a tela como estão. */
const DATABASE_MESSAGES: Record<string, string> = {
  "A retirada é maior que o saldo da meta":
    "A retirada é maior que o saldo da meta. Confira o valor.",
  "Meta arquivada não recebe aportes nem retiradas. Reative a meta antes.":
    "Meta arquivada não recebe aportes nem retiradas. Reative a meta antes.",
};

export type GoalActionResult = { ok: boolean; message: string };

function revalidateGoalPages() {
  revalidatePath("/metas", "layout");
}

async function requireUserId() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return { supabase, userId: typeof userId === "string" ? userId : null };
}

/** Cria uma meta ou, com id, edita a existente. */
export async function saveGoalAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(GOAL_FIELDS.map((name) => [name, textField(formData, name)]));
  const parsed = goalSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const row = { name: input.name, target_cents: input.amount, deadline: input.deadline };
  const result = input.id
    ? await supabase.from("financial_goals").update(row).eq("id", input.id).select("id")
    : await supabase.from("financial_goals").insert(row).select("id");
  if (result.error) return { status: "error", message: GENERIC_ERROR, values };
  if (!result.data || result.data.length === 0) {
    return { status: "error", message: NOT_FOUND, values };
  }

  revalidateGoalPages();
  return {
    status: "success",
    message: input.id ? "Meta atualizada." : `Meta "${input.name}" criada.`,
  };
}

/**
 * Arquiva a meta (concluída ou cancelada) ou, com null, reativa. Arquivada,
 * ela sai da lista principal e não recebe aportes (F2).
 */
export async function setGoalArchivedAction(
  id: string,
  reason: "completed" | "cancelled" | null,
): Promise<GoalActionResult> {
  const parsed = goalIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("financial_goals")
    .update({
      archived_at: reason ? new Date().toISOString() : null,
      archived_reason: reason,
    })
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, message: GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateGoalPages();
  return {
    ok: true,
    message:
      reason === "completed"
        ? "Meta concluída. Parabéns!"
        : reason === "cancelled"
          ? "Meta arquivada."
          : "Meta reativada.",
  };
}

/** Exclui uma meta sem aportes. Com aportes, o banco recusa (F2). */
export async function deleteGoalAction(id: string): Promise<GoalActionResult> {
  const parsed = goalIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("financial_goals")
    .delete()
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, message: error.code === "23503" ? HAS_HISTORY : GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateGoalPages();
  return { ok: true, message: "Meta excluída." };
}

/** Registra ou edita um aporte ou uma retirada. */
export async function saveContributionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = Object.fromEntries(
    CONTRIBUTION_FIELDS.map((name) => [name, textField(formData, name)]),
  );
  const parsed = contributionSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);
  const input = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const row = {
    goal_id: input.goalId,
    kind: input.kind,
    amount_cents: input.amount,
    occurred_on: input.occurredOn,
    notes: input.notes,
  };
  const result = input.id
    ? await supabase.from("goal_contributions").update(row).eq("id", input.id).select("id")
    : await supabase.from("goal_contributions").insert(row).select("id");
  if (result.error) {
    const known = DATABASE_MESSAGES[result.error.message];
    const message = known ?? (result.error.code === "23503" ? NOT_FOUND : GENERIC_ERROR);
    return { status: "error", message, values };
  }
  if (!result.data || result.data.length === 0) {
    return { status: "error", message: CONTRIBUTION_NOT_FOUND, values };
  }

  revalidateGoalPages();
  const what = input.kind === "deposit" ? "Aporte" : "Retirada";
  return {
    status: "success",
    message: input.id
      ? `${what} atualizad${input.kind === "deposit" ? "o" : "a"}.`
      : `${what} de ${formatCents(input.amount)} registrad${input.kind === "deposit" ? "o" : "a"}.`,
  };
}

/** Exclui um aporte ou uma retirada (o saldo da meta nunca fica negativo). */
export async function deleteContributionAction(id: string): Promise<GoalActionResult> {
  const parsed = goalIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: CONTRIBUTION_NOT_FOUND };

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("goal_contributions")
    .delete()
    .eq("id", parsed.data)
    .select("id");
  if (error) {
    const known = DATABASE_MESSAGES[error.message];
    return {
      ok: false,
      message:
        error.message === "A retirada é maior que o saldo da meta"
          ? "Sem este aporte, as retiradas passariam do saldo da meta. Exclua a retirada antes."
          : (known ?? GENERIC_ERROR),
    };
  }
  if (!data || data.length === 0) return { ok: false, message: CONTRIBUTION_NOT_FOUND };

  revalidateGoalPages();
  return { ok: true, message: "Movimento excluído." };
}
