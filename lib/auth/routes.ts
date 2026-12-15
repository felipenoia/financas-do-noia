// Rotas públicas e regras de redirecionamento da autenticação (seção 5).

/** Telas de quem ainda não entrou. Quem já está logado é levado ao painel. */
export const guestOnlyPaths = ["/entrar", "/cadastro", "/recuperar-senha"] as const;

/** Rotas abertas a qualquer pessoa, logada ou não. */
const openPathPrefixes = ["/auth/"] as const;

/** Confirmação de conta excluída (F4): a pessoa já não tem sessão. */
export const ACCOUNT_DELETED_PATH = "/conta-excluida";
const openPaths = [ACCOUNT_DELETED_PATH] as const;

export const LOGIN_PATH = "/entrar";
export const HOME_PATH = "/painel";
export const RESET_PASSWORD_PATH = "/redefinir-senha";

/** Destino dos links enviados por e-mail, por tipo de pedido (D-74). */
export type ConfirmFlow = "signup" | "recovery";
export const CONFIRM_PATHS: Record<ConfirmFlow, string> = {
  signup: "/auth/confirm",
  recovery: "/auth/confirm/recuperacao",
};

/** Avisos que a confirmação por e-mail passa para a tela de login. */
export const CONFIRM_NOTICE = {
  invalidLink: "link-invalido",
  recoveryOtherBrowser: "link-outro-navegador",
  emailConfirmed: "email-confirmado",
} as const;

export function isGuestOnlyPath(pathname: string): boolean {
  return guestOnlyPaths.some((p) => pathname === p);
}

export function isPrivatePath(pathname: string): boolean {
  if (isGuestOnlyPath(pathname)) return false;
  if (openPaths.some((p) => pathname === p)) return false;
  return !openPathPrefixes.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Aceita só caminhos internos para o parâmetro "next", evitando redirecionamento
 * para outro site (open redirect). Qualquer outra coisa volta ao painel.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return HOME_PATH;
  }
  try {
    const url = new URL(next, "http://interno.invalid");
    if (url.origin !== "http://interno.invalid") return HOME_PATH;
    return `${url.pathname}${url.search}`;
  } catch {
    return HOME_PATH;
  }
}
