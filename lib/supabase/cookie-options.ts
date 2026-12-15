import type { CookieOptions } from "@supabase/ssr";

/**
 * Atributos forçados em todo cookie de sessão (seção 5 e F3 do planejamento):
 * HttpOnly (scripts não leem o token), SameSite=Lax (protege contra CSRF) e
 * Secure quando o site roda em HTTPS. O restante (validade, caminho) vem da
 * biblioteca.
 */
export function hardenCookieOptions(options: CookieOptions, siteUrl: string): CookieOptions {
  return {
    ...options,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(siteUrl).protocol === "https:",
  };
}
