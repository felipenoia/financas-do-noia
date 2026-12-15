"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { categoryIdSchema, createCategorySchema, updateCategorySchema } from "./schemas";

const DUPLICATE = "Já existe uma categoria com esse nome.";
const NOT_FOUND = "Categoria não encontrada.";

export type CategoryActionResult = { ok: boolean; message: string };

async function session() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  return { supabase, signedIn: typeof claims?.claims.sub === "string" };
}

function revalidateCategoryPages() {
  revalidatePath("/configuracoes/categorias");
  revalidatePath("/movimentacoes");
  revalidatePath("/painel");
}

export async function createCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    name: textField(formData, "name"),
    kind: textField(formData, "kind"),
    color: textField(formData, "color"),
  };
  const parsed = createCategorySchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);

  const { supabase, signedIn } = await session();
  if (!signedIn) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const { error } = await supabase.from("categories").insert(parsed.data);
  if (error) {
    if (error.code === "23505") {
      return { status: "error", fieldErrors: { name: [DUPLICATE] }, values };
    }
    return { status: "error", message: GENERIC_ERROR, values };
  }

  revalidateCategoryPages();
  return { status: "success", message: `Categoria "${parsed.data.name}" criada.` };
}

export async function updateCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    id: textField(formData, "id"),
    name: textField(formData, "name"),
    color: textField(formData, "color"),
  };
  const parsed = updateCategorySchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);

  const { supabase, signedIn } = await session();
  if (!signedIn) return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };

  const { data, error } = await supabase
    .from("categories")
    .update({ name: parsed.data.name, color: parsed.data.color })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) {
    if (error.code === "23505") {
      return { status: "error", fieldErrors: { name: [DUPLICATE] }, values };
    }
    return { status: "error", message: GENERIC_ERROR, values };
  }
  if (!data || data.length === 0) return { status: "error", message: NOT_FOUND, values };

  revalidateCategoryPages();
  return { status: "success", message: "Categoria atualizada." };
}

/** Arquiva (esconde dos formulários) ou reativa uma categoria. */
export async function setCategoryArchivedAction(
  id: string,
  archived: boolean,
): Promise<CategoryActionResult> {
  const parsed = categoryIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };
  const { supabase, signedIn } = await session();
  if (!signedIn) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("categories")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, message: GENERIC_ERROR };
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateCategoryPages();
  return {
    ok: true,
    message: archived
      ? "Categoria arquivada. Ela some dos formulários, mas o histórico continua."
      : "Categoria reativada.",
  };
}

/** Exclui uma categoria personalizada sem movimentações. */
export async function deleteCategoryAction(id: string): Promise<CategoryActionResult> {
  const parsed = categoryIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: NOT_FOUND };
  const { supabase, signedIn } = await session();
  if (!signedIn) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase
    .from("categories")
    .delete()
    .eq("id", parsed.data)
    .eq("is_default", false)
    .select("id");
  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        message:
          "Essa categoria tem movimentações. Arquive-a para escondê-la sem perder o histórico.",
      };
    }
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data || data.length === 0) return { ok: false, message: NOT_FOUND };

  revalidateCategoryPages();
  return { ok: true, message: "Categoria excluída." };
}
