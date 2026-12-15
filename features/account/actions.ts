"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCOUNT_DELETED_PATH } from "@/lib/auth/routes";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { textField, validationError, type FormState } from "@/lib/forms/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestAccountDeletion } from "./delete-request";
import { deleteAccountSchema } from "./schemas";

/**
 * Exclusão de conta (F4): valida os campos, confere a sessão no servidor de
 * autenticação e chama a Edge Function, que confere a senha e apaga o usuário.
 * O navegador nunca fala com a função, e a chave secreta nunca passa por aqui.
 */
export async function deleteAccountAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { confirmation: textField(formData, "confirmation") };
  const parsed = deleteAccountSchema.safeParse({
    accountPassword: textField(formData, "accountPassword"),
    confirmation: values.confirmation,
  });
  if (!parsed.success) return validationError(parsed.error, values);

  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (authError || !auth.user || !accessToken) {
    return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };
  }

  const env = getEnv();
  const result = await requestAccountDeletion({
    functionUrl: `${env.SUPABASE_URL}/functions/v1/delete-account`,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
    accessToken,
    password: parsed.data.accountPassword,
  });

  switch (result) {
    case "deleted":
      break;
    case "wrong_password":
      return {
        status: "error",
        fieldErrors: { accountPassword: ["Senha incorreta. Nada foi apagado."] },
        values,
      };
    case "rate_limited":
      return {
        status: "error",
        message: "Muitas tentativas seguidas. Aguarde alguns minutos. Nada foi apagado.",
        values,
      };
    case "unauthorized":
      return { status: "error", message: SESSION_EXPIRED_MESSAGE, values };
    default:
      return {
        status: "error",
        message:
          "Não foi possível confirmar a exclusão agora. Tente de novo: se a conta já tiver sido apagada, você verá a confirmação.",
        values,
      };
  }

  // Conta apagada: limpa a sessão deste navegador. O signOut local apaga os
  // cookies mesmo com o usuário já inexistente; a remoção direta garante.
  await supabase.auth.signOut({ scope: "local" });
  const cookieStore = await cookies();
  for (const cookie of cookieStore.getAll()) {
    if (/^sb-.+-auth-token(\.\d+)?$/.test(cookie.name)) cookieStore.delete(cookie.name);
  }
  redirect(ACCOUNT_DELETED_PATH);
}
