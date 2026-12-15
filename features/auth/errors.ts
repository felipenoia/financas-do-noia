import type { AuthError } from "@supabase/supabase-js";

// Mensagens em português para os erros do Supabase Auth. O login usa sempre a
// mesma mensagem genérica, para não revelar se o e-mail existe (seção 5).
const messages: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail pelo link que enviamos antes de entrar.",
  weak_password: "Essa senha é fraca. Use pelo menos 8 caracteres e evite senhas comuns.",
  same_password: "A nova senha precisa ser diferente da atual.",
  over_request_rate_limit: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  over_email_send_rate_limit: "Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.",
  signup_disabled: "Novos cadastros estão desativados no momento.",
  session_not_found: "Sua sessão expirou. Entre novamente.",
  reauthentication_needed: "Por segurança, informe sua senha atual para continuar.",
  current_password_mismatch: "A senha atual está incorreta.",
  current_password_invalid: "A senha atual está incorreta.",
};

export const GENERIC_ERROR = "Não foi possível concluir agora. Tente novamente em instantes.";

export function authErrorMessage(error: AuthError): string {
  return (error.code && messages[error.code]) || GENERIC_ERROR;
}
