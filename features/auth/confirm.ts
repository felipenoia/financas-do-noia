import "server-only";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  CONFIRM_NOTICE,
  HOME_PATH,
  LOGIN_PATH,
  RESET_PASSWORD_PATH,
  type ConfirmFlow,
} from "@/lib/auth/routes";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Recebe os links dos e-mails de confirmação de cadastro e de recuperação de senha.
// Aceita dois formatos (D-74):
// 1. token_hash: dos modelos de e-mail próprios; funciona em qualquer navegador.
// 2. code: do modelo padrão do Supabase, que confirma o link no próprio Supabase
//    e devolve um código PKCE. O código só é trocado por sessão no navegador que
//    pediu o e-mail, porque depende do cookie criado no pedido.
const allowedTypes = new Set<EmailOtpType>(["email", "recovery"]);

function redirectTo(request: NextRequest, path: string, params: Record<string, string> = {}) {
  const url = new URL(path, request.url);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return NextResponse.redirect(url);
}

export async function handleEmailConfirmation(request: NextRequest, flow: ConfirmFlow) {
  const search = request.nextUrl.searchParams;
  const tokenHash = search.get("token_hash");
  const type = search.get("type") as EmailOtpType | null;
  const code = search.get("code");

  if (tokenHash && type && allowedTypes.has(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return redirectTo(request, type === "recovery" ? RESET_PASSWORD_PATH : HOME_PATH);
    return redirectTo(request, LOGIN_PATH, { erro: CONFIRM_NOTICE.invalidLink });
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirectTo(request, flow === "recovery" ? RESET_PASSWORD_PATH : HOME_PATH);
    // O Supabase só emite o código depois de validar o link, então no cadastro o
    // e-mail já está confirmado: falta apenas entrar com a senha.
    if (flow === "signup")
      return redirectTo(request, LOGIN_PATH, { aviso: CONFIRM_NOTICE.emailConfirmed });
    return redirectTo(request, LOGIN_PATH, { erro: CONFIRM_NOTICE.recoveryOtherBrowser });
  }

  return redirectTo(request, LOGIN_PATH, { erro: CONFIRM_NOTICE.invalidLink });
}
