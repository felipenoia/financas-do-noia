import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { HOME_PATH, isGuestOnlyPath, isPrivatePath, LOGIN_PATH } from "@/lib/auth/routes";
import { buildCsp, createNonce, HSTS_HEADER } from "@/lib/security/headers";
import { updateSession } from "@/lib/supabase/proxy";

// Proteção de rotas e renovação de sessão (seção 5 do planejamento).
// É a primeira barreira; cada Server Action e cada consulta verificam a sessão
// de novo, e o RLS do banco é a garantia final.
export async function proxy(request: NextRequest) {
  const env = getEnv();
  // CSP com nonce novo a cada requisição (Fase 12). O Next.js lê o nonce do
  // cabeçalho da requisição e o aplica aos próprios scripts.
  const https = env.SITE_URL.startsWith("https://");
  const csp = buildCsp({
    nonce: createNonce(),
    development: process.env.NODE_ENV === "development",
    https,
  });
  const { response, userId } = await updateSession(request, env, {
    "Content-Security-Policy": csp,
  });
  const { pathname, search } = request.nextUrl;

  let result: NextResponse;
  if (!userId && isPrivatePath(pathname)) {
    const url = new URL(LOGIN_PATH, request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    result = redirectKeepingCookies(url, response());
  } else if (userId && isGuestOnlyPath(pathname)) {
    result = redirectKeepingCookies(new URL(HOME_PATH, request.url), response());
  } else {
    result = response();
  }

  result.headers.set("Content-Security-Policy", csp);
  if (https) result.headers.set(HSTS_HEADER.key, HSTS_HEADER.value);
  return result;
}

/** Redireciona sem perder os cookies renovados nesta requisição. */
function redirectKeepingCookies(url: URL, from: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
