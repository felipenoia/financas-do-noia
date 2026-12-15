"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authErrorMessage, GENERIC_ERROR } from "@/features/auth/errors";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { changePasswordSchema, profileSchema } from "./schemas";

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { fullName: textField(formData, "fullName") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (typeof userId !== "string") {
    return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };
  }

  // O RLS também garante que só o próprio perfil pode ser alterado.
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName })
    .eq("id", userId);
  if (error) return { status: "error", message: GENERIC_ERROR, values };

  revalidatePath("/configuracoes");
  return { status: "success", message: "Dados salvos." };
}

export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = changePasswordSchema.safeParse({
    currentPassword: textField(formData, "currentPassword"),
    password: textField(formData, "password"),
    confirmPassword: textField(formData, "confirmPassword"),
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createSupabaseServerClient();
  // Operação sensível: getUser() consulta o servidor de autenticação.
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) return { status: "error", message: SESSION_EXPIRED_MESSAGE };

  // O Supabase confere a senha atual (require_current_password).
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    current_password: parsed.data.currentPassword,
  });
  if (error) {
    if (error.code === "current_password_invalid" || error.code === "current_password_mismatch") {
      return {
        status: "error",
        fieldErrors: { currentPassword: ["A senha atual está incorreta."] },
      };
    }
    return { status: "error", message: authErrorMessage(error) };
  }
  return { status: "success", message: "Senha alterada." };
}

export async function signOutEverywhereAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  // Revoga as sessões de todos os aparelhos (seção 5).
  await supabase.auth.signOut({ scope: "global" });
  redirect(LOGIN_PATH);
}
