// Chamada à Edge Function delete-account (F4), de servidor para servidor.
// Separada da Server Action para ser testada sem rede (tests/unit).

export type DeletionResult =
  | "deleted"
  | "wrong_password"
  | "unauthorized"
  | "rate_limited"
  | "invalid_request"
  | "unavailable";

const KNOWN: ReadonlySet<string> = new Set([
  "deleted",
  "wrong_password",
  "unauthorized",
  "rate_limited",
  "invalid_request",
]);

export type DeletionRequest = {
  functionUrl: string;
  publishableKey: string;
  accessToken: string;
  password: string;
  fetchImpl?: typeof fetch;
  /** Tentativas extras quando a resposta se perde (rede, tempo, erro 5xx). */
  retries?: number;
  timeoutMs?: number;
};

/**
 * Envia o token no cabeçalho Authorization e a senha no corpo. Se a resposta
 * se perder, tenta de novo com o mesmo token (até 2 vezes): a função é
 * idempotente e responde "deleted" quando o usuário já não existe.
 */
export async function requestAccountDeletion({
  functionUrl,
  publishableKey,
  accessToken,
  password,
  fetchImpl = fetch,
  retries = 2,
  timeoutMs = 15_000,
}: DeletionRequest): Promise<DeletionResult> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetchImpl(functionUrl, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (response.status >= 500) continue;
      const body = (await response.json().catch(() => null)) as { status?: unknown } | null;
      const status = typeof body?.status === "string" ? body.status : null;
      if (status && KNOWN.has(status)) return status as DeletionResult;
      // Recusa do próprio Supabase antes da função (token inválido ou vencido).
      if (response.status === 401) return "unauthorized";
      return "unavailable";
    } catch {
      // Rede ou tempo esgotado: tenta de novo.
    }
  }
  return "unavailable";
}
