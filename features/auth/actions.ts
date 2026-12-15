"use server";

import { redirect } from "next/navigation";
import { getEnv } from "@/lib/env";
import {
  CONFIRM_PATHS,
  HOME_PATH,
  LOGIN_PATH,
  safeNextPath,
  type ConfirmFlow,
} from "@/lib/auth/routes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authErrorMessage } from "./errors";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import {
  newPasswordSchema,
  passwordResetRequestSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";

// Server Actions de autenticação (seção 5). Toda entrada é validada aqui no
// servidor com Zod; o navegador nunca fala com o Supabase.

function confirmUrl(flow: ConfirmFlow): string {
  return new URL(CONFIRM_PATHS[flow], getEnv().SITE_URL).toString();
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: textField(formData, "email"), next: textField(formData, "next") };
  const parsed = signInSchema.safeParse({ ...values, password: textField(formData, "password") });
  if (!parsed.success) return validationError(parsed.error, values);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { status: "error", message: authErrorMessage(error), values };

  redirect(safeNextPath(parsed.data.next));
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { fullName: textField(formData, "fullName"), email: textField(formData, "email") };
  const parsed = signUpSchema.safeParse({ ...values, password: textField(formData, "password") });
  if (!parsed.success) return validationError(parsed.error, values);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: confirmUrl("signup"), data: { full_name: parsed.data.fullName } },
  });
  if (error) return { status: "error", message: authErrorMessage(error), values };

  // Com confirmação de e-mail ativa, o Supabase responde igual para e-mail novo
  // ou já cadastrado, o que evita revelar quem tem conta.
  return {
    status: "success",
    message: `Enviamos um link de confirmação para ${parsed.data.email}. Abra o e-mail para ativar sua conta.`,
  };
}

export async function requestPasswordResetAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { email: textField(formData, "email") };
  const parsed = passwordResetRequestSchema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error, values);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: confirmUrl("recovery"),
  });
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
    return { status: "error", message: authErrorMessage(error), values };
  }

  // Mesma resposta exista ou não a conta.
  return {
    status: "success",
    message: `Se houver uma conta com ${parsed.data.email}, enviamos um link para criar uma nova senha.`,
  };
}

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({
    password: textField(formData, "password"),
    confirmPassword: textField(formData, "confirmPassword"),
  });
  if (!parsed.success) return validationError(parsed.error);

  const supabase = await createSupabaseServerClient();
  // Operação sensível: getUser() consulta o servidor de autenticação (seção 5).
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { status: "error", message: "O link expirou. Peça um novo link de redefinição." };
  }

  // Sem senha atual: o Supabase só aceita isto numa sessão aberta pelo link de
  // recuperação (require_current_password).
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: authErrorMessage(error) };

  redirect(HOME_PATH);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  // Revoga o token de renovação desta sessão e apaga os cookies.
  await supabase.auth.signOut({ scope: "local" });
  redirect(LOGIN_PATH);
}
