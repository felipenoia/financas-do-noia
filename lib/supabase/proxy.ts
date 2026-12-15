import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { NextResponse, type NextRequest } from "next/server";
import type { ServerEnv } from "@/lib/env";
import { hardenCookieOptions } from "./cookie-options";

/**
 * Renova a sessão a cada requisição de página (seção 5): cria o cliente e chama
 * getUser() logo em seguida, sem código no meio. Se o token venceu, a
 * biblioteca usa o token de renovação e os novos cookies são gravados na
 * requisição (para o restante dela) e na resposta.
 */
export async function updateSession(
  request: NextRequest,
  env: ServerEnv,
  extraRequestHeaders: Record<string, string> = {},
) {
  // Cabeçalhos repassados à renderização (por exemplo, o nonce da CSP), mais os
  // cookies da requisição, que podem ter sido renovados logo abaixo.
  const forward = () => {
    const headers = new Headers(request.headers);
    for (const [key, value] of Object.entries(extraRequestHeaders)) headers.set(key, value);
    return { headers };
  };
  let response = NextResponse.next({ request: forward() });

  const supabase = createServerClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request: forward() });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, hardenCookieOptions(options, env.SITE_URL));
        }
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Decisão D-26 (F3, teste 5): getUser() consulta o servidor de autenticação e
  // recusa na hora uma sessão encerrada (logout, exclusão), mesmo que o token de
  // acesso ainda tenha assinatura válida. getClaims() só conferiria a assinatura.
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id ?? null;

  return { response: () => response, userId };
}
