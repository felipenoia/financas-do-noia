import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { HOME_PATH, isGuestOnlyPath, isPrivatePath, LOGIN_PATH } from "@/lib/auth/routes";
import { updateSession } from "@/lib/supabase/proxy";

// Proteção de rotas e renovação de sessão (seção 5 do planejamento).
// É a primeira barreira; cada Server Action e cada consulta verificam a sessão
// de novo, e o RLS do banco é a garantia final.
export async function proxy(request: NextRequest) {
  const { response, userId } = await updateSession(request, getEnv());
  const { pathname, search } = request.nextUrl;

  if (!userId && isPrivatePath(pathname)) {
    const url = new URL(LOGIN_PATH, request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return redirectKeepingCookies(url, response());
  }

  if (userId && isGuestOnlyPath(pathname)) {
    return redirectKeepingCookies(new URL(HOME_PATH, request.url), response());
  }

  return response();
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
