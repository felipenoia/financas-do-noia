// Política de segurança de conteúdo (CSP) e cabeçalhos de segurança (Fase 12).
// Funções puras: o proxy gera o nonce a cada requisição e aplica o resultado.

export type CspOptions = {
  nonce: string;
  /** Em desenvolvimento o React usa eval para mostrar erros do servidor. */
  development: boolean;
  /** Só com HTTPS: pedir que o navegador nunca carregue nada por HTTP. */
  https: boolean;
};

/**
 * Único script em linha que o React grava na parte estática da página
 * (pré-renderizada no build, antes de existir nonce). Liberado pelo hash exato
 * do conteúdo; o teste de CSP de ponta a ponta acusa se o React mudar o texto.
 */
export const REACT_SHELL_SCRIPT = "requestAnimationFrame(function(){$RT=performance.now()});";
export const REACT_SHELL_SCRIPT_HASH = "sha256-7mu4H06fwDCjmnxxr/xNHyuQC6pLTHr4M2E4jXw5WZs=";

/**
 * Scripts: arquivos do próprio site ('self'), scripts em linha com o nonce
 * desta requisição e o script fixo do React pelo hash. Sem 'strict-dynamic':
 * com Cache Components a parte estática da página é gerada no build e os
 * arquivos de script dela não levam nonce, então 'self' é que os autoriza.
 * Nenhum script de outro domínio e nenhum script em linha injetado roda.
 * Estilos: arquivos do app e blocos com nonce. Atributos style="" continuam
 * permitidos (style-src-attr): barras de progresso e gráficos usam largura e
 * cor calculadas, e um atributo de estilo não executa código.
 * O navegador não fala com o Supabase (a sessão fica só no servidor), então
 * connect-src é só o próprio site.
 */
export function buildCsp({ nonce, development, https }: CspOptions): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' '${REACT_SHELL_SCRIPT_HASH}'${development ? " 'unsafe-eval'" : ""}`,
    development ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    "worker-src 'self'",
  ];
  if (https) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

/** Cabeçalhos fixos, iguais em toda resposta (configurados no next.config). */
export const STATIC_SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

/** HSTS só faz sentido em HTTPS; em localhost travaria o navegador em HTTPS. */
export const HSTS_HEADER = {
  key: "Strict-Transport-Security",
  value: "max-age=63072000; includeSubDomains",
} as const;

/** Nonce imprevisível, um por requisição (128 bits, base64). */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
