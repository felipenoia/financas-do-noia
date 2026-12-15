// Exclusão de conta (decisão T1, fluxo F4 do planejamento).
//
// Roda no Supabase, o único lugar onde existe a chave secreta. Quem chama é o
// servidor do app (Server Action), nunca o navegador. A função identifica o
// usuário só pelo token de sessão, confere a senha atual e apaga o usuário em
// auth.users; a cascata de user_id apaga todos os dados do app na mesma
// transação (R5). Responde só com um status, sem dados do usuário, e nunca
// registra cabeçalhos, corpo ou variáveis de ambiente em log.
//
// Sem dependências: fala com a API de autenticação do próprio projeto por
// fetch, o que evita baixar pacotes em tempo de execução.

type Outcome =
  | "deleted"
  | "invalid_request"
  | "unauthorized"
  | "wrong_password"
  | "rate_limited"
  | "server_error";

const STATUS: Record<Outcome, number> = {
  deleted: 200,
  invalid_request: 400,
  unauthorized: 401,
  wrong_password: 403,
  rate_limited: 429,
  server_error: 500,
};

function reply(outcome: Outcome): Response {
  return new Response(JSON.stringify({ status: outcome }), {
    status: STATUS[outcome],
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** Lê a chave "default" dos dicionários de chaves que o Supabase injeta. */
function key(name: "SUPABASE_PUBLISHABLE_KEYS" | "SUPABASE_SECRET_KEYS"): string | null {
  try {
    const keys = JSON.parse(Deno.env.get(name) ?? "{}") as Record<string, unknown>;
    const value = keys["default"];
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

type AuthUser = { id?: unknown; email?: unknown };
type AuthError = { error_code?: unknown };

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function handle(request: Request): Promise<Outcome> {
  if (request.method !== "POST") return "invalid_request";

  // 1. Token: a verificação de JWT do Supabase já recusou tokens inválidos ou
  //    vencidos antes deste código rodar (verify_jwt ligado).
  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return "unauthorized";

  // 2. Corpo: só a senha. Qualquer outro campo é ignorado; nenhum id é aceito.
  let password: unknown;
  try {
    const body = (await request.json()) as Record<string, unknown>;
    password = body["password"];
  } catch {
    return "invalid_request";
  }
  if (typeof password !== "string" || password.length === 0 || password.length > 72) {
    return "invalid_request";
  }

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = key("SUPABASE_PUBLISHABLE_KEYS");
  const secretKey = key("SUPABASE_SECRET_KEYS");
  if (!url || !publishableKey || !secretKey) return "server_error";
  const auth = `${url}/auth/v1`;
  const json = { "Content-Type": "application/json" };

  // 3. Identificação: o id e o e-mail saem só da resposta do servidor de
  //    autenticação para este token.
  const userResponse = await fetch(`${auth}/user`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
  });
  if (!userResponse.ok) {
    const error = await readJson<AuthError>(userResponse);
    // Token com assinatura válida de um usuário que já não existe: a exclusão
    // já aconteceu (resposta perdida, clique duplo). Idempotente: sucesso.
    if (error?.error_code === "user_not_found") return "deleted";
    return "unauthorized";
  }
  const user = await readJson<AuthUser>(userResponse);
  const userId = typeof user?.id === "string" ? user.id : null;
  const email = typeof user?.email === "string" ? user.email : null;
  if (!userId || !email) return "unauthorized";

  // 4. Senha atual: um login temporário, que é encerrado em seguida.
  const signIn = await fetch(`${auth}/token?grant_type=password`, {
    method: "POST",
    headers: { ...json, apikey: publishableKey },
    body: JSON.stringify({ email, password }),
  });
  if (!signIn.ok) {
    await signIn.body?.cancel();
    if (signIn.status === 429) return "rate_limited";
    return "wrong_password";
  }
  const session = await readJson<{ access_token?: unknown; user?: AuthUser }>(signIn);
  const checkToken = typeof session?.access_token === "string" ? session.access_token : null;
  if (checkToken) {
    // Encerra só a sessão temporária (a do usuário no app segue até o fim).
    const logout = await fetch(`${auth}/logout?scope=local`, {
      method: "POST",
      headers: { apikey: publishableKey, Authorization: `Bearer ${checkToken}` },
    });
    await logout.body?.cancel();
  }
  if (session?.user?.id !== userId) return "unauthorized";

  // 5. Exclusão definitiva, com a chave secreta, só agora.
  const deletion = await fetch(`${auth}/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: { ...json, apikey: secretKey, Authorization: `Bearer ${secretKey}` },
    body: JSON.stringify({ should_soft_delete: false }),
  });
  await deletion.body?.cancel();
  if (deletion.ok || deletion.status === 404) return "deleted";
  return "server_error";
}

Deno.serve(async (request) => {
  try {
    return reply(await handle(request));
  } catch {
    return reply("server_error");
  }
});
