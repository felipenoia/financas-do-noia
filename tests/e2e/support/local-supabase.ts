import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

// Acesso ao Supabase LOCAL só para preparar os testes. A chave secreta local é
// lida da CLI em tempo de execução e nunca é gravada em arquivo.

type LocalStatus = {
  API_URL: string;
  SECRET_KEY: string;
  PUBLISHABLE_KEY: string;
  MAILPIT_URL: string;
};

let status: LocalStatus | undefined;

function localStatus(): LocalStatus {
  if (!status) {
    const raw = execFileSync("npx", ["supabase", "status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    status = JSON.parse(raw) as LocalStatus;
  }
  return status;
}

export type TestUser = { id: string; email: string; password: string; fullName: string };

export function newEmail(prefix = "teste"): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@exemplo.test`;
}

/** Cria um usuário já confirmado pela API administrativa local. */
export async function createConfirmedUser(fullName = "Pessoa de Teste"): Promise<TestUser> {
  const { API_URL, SECRET_KEY } = localStatus();
  const email = newEmail();
  const password = `Senha-${randomUUID()}`;
  const response = await fetch(`${API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: SECRET_KEY,
      Authorization: `Bearer ${SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    }),
  });
  if (!response.ok)
    throw new Error(`Falha ao criar usuário de teste: ${response.status} ${await response.text()}`);
  const body = (await response.json()) as { id: string };
  return { id: body.id, email, password, fullName };
}

/**
 * Converte o link do nosso modelo de e-mail (token_hash) no link que o modelo
 * padrão do Supabase enviaria ({{ .ConfirmationURL }}): /auth/v1/verify com o
 * mesmo token e o mesmo redirect_to. Usado para testar o fluxo com código (D-74).
 */
export function supabaseDefaultLink(customLink: string, verifyType: "signup" | "recovery"): string {
  const { API_URL } = localStatus();
  const url = new URL(customLink);
  const token = url.searchParams.get("token_hash");
  if (!token) throw new Error(`Link sem token_hash: ${customLink}`);
  const redirect = `${url.origin}${url.pathname}`;
  const verify = new URL(`${API_URL}/auth/v1/verify`);
  verify.searchParams.set("token", token);
  verify.searchParams.set("type", verifyType);
  verify.searchParams.set("redirect_to", redirect);
  return verify.toString();
}

type MailpitSummary = { ID: string; Subject: string };

/** Espera o e-mail mais recente para o destinatário e devolve o primeiro link dele. */
export async function latestEmailLink(to: string, timeoutMs = 15_000): Promise<string> {
  const { MAILPIT_URL } = localStatus();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=1`,
    );
    const { messages } = (await search.json()) as { messages: MailpitSummary[] };
    const first = messages[0];
    if (first) {
      const message = await fetch(`${MAILPIT_URL}/api/v1/message/${first.ID}`);
      const { HTML } = (await message.json()) as { HTML: string };
      const href = /href="([^"]+)"/.exec(HTML)?.[1];
      if (href) return href.replaceAll("&amp;", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Nenhum e-mail com link chegou para ${to}`);
}

/**
 * Cliente REST mínimo que age COMO o usuário (chave pública + token dele).
 * Assim os dados de teste passam pelo RLS, como no app.
 */
export async function restAsUser(user: TestUser) {
  const { API_URL, PUBLISHABLE_KEY } = localStatus();
  const login = await fetch(`${API_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  if (!login.ok) throw new Error(`Falha no login de teste: ${login.status}`);
  const { access_token: token } = (await login.json()) as { access_token: string };
  const headers = {
    apikey: PUBLISHABLE_KEY,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  return {
    token,
    /** Requisição crua à API REST, para testes de ataque (não lança erro). */
    request: (method: string, path: string, body?: unknown, extra?: Record<string, string>) =>
      rawRequest(`${API_URL}${path}`, method, { ...headers, ...extra }, body),
    /** Insere uma linha por vez (o PostgREST exige as mesmas chaves num lote). */
    async insert<T extends Record<string, unknown>>(table: string, rows: T[]) {
      const inserted: Array<T & { id: string }> = [];
      for (const row of rows) {
        const response = await fetch(`${API_URL}/rest/v1/${table}`, {
          method: "POST",
          headers: { ...headers, Prefer: "return=representation" },
          body: JSON.stringify(row),
        });
        if (!response.ok)
          throw new Error(
            `Falha ao inserir em ${table}: ${response.status} ${await response.text()}`,
          );
        inserted.push(...((await response.json()) as Array<T & { id: string }>));
      }
      return inserted;
    },
    /** Chama uma função do banco (RPC) como o usuário. */
    async rpc<T>(name: string, args: Record<string, unknown>) {
      const response = await fetch(`${API_URL}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers,
        body: JSON.stringify(args),
      });
      if (!response.ok)
        throw new Error(`Falha na função ${name}: ${response.status} ${await response.text()}`);
      return (await response.json()) as T;
    },
    async select<T>(table: string, query: string) {
      const response = await fetch(`${API_URL}/rest/v1/${table}?${query}`, { headers });
      if (!response.ok) throw new Error(`Falha ao ler ${table}: ${response.status}`);
      return (await response.json()) as T[];
    },
  };
}

export type RawResponse = { status: number; body: unknown };

async function rawRequest(
  url: string,
  method: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<RawResponse> {
  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: unknown = text;
  try {
    parsed = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    // Corpo que não é JSON fica como texto.
  }
  return { status: response.status, body: parsed };
}

/** Requisição sem login: só a chave pública, como qualquer visitante. */
export function anonRequest(method: string, path: string, body?: unknown, token?: string) {
  const { API_URL, PUBLISHABLE_KEY } = localStatus();
  const headers: Record<string, string> = {
    apikey: PUBLISHABLE_KEY,
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return rawRequest(`${API_URL}${path}`, method, headers, body);
}

/**
 * Leitura com a chave secreta LOCAL (ignora o RLS), só para os testes
 * conferirem o que sobrou no banco depois de uma exclusão de conta.
 */
export async function adminSelect(table: string, query: string): Promise<unknown[]> {
  const { API_URL, SECRET_KEY } = localStatus();
  const response = await fetch(`${API_URL}/rest/v1/${table}?${query}`, {
    headers: { apikey: SECRET_KEY, Authorization: `Bearer ${SECRET_KEY}` },
  });
  if (!response.ok) throw new Error(`Falha ao ler ${table}: ${response.status}`);
  return (await response.json()) as unknown[];
}

/** Login direto na API de autenticação, devolvendo os dois tokens. */
export async function passwordLogin(email: string, password: string) {
  const response = await anonRequest("POST", "/auth/v1/token?grant_type=password", {
    email,
    password,
  });
  const body = response.body as { access_token?: string; refresh_token?: string } | null;
  return {
    status: response.status,
    accessToken: body?.access_token,
    refreshToken: body?.refresh_token,
  };
}

/** Chama a Edge Function de exclusão diretamente, como faria um programa qualquer. */
export function callDeleteFunction(token: string, body: unknown) {
  return anonRequest("POST", "/functions/v1/delete-account", body, token);
}
