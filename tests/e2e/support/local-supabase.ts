import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

// Acesso ao Supabase LOCAL só para preparar os testes. A chave secreta local é
// lida da CLI em tempo de execução e nunca é gravada em arquivo.

type LocalStatus = { API_URL: string; SECRET_KEY: string; MAILPIT_URL: string };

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
