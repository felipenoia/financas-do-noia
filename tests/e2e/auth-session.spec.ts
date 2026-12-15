import { expect, test } from "@playwright/test";
import { sessionCookies, signIn, WAIT_FOR_REFRESH_MS } from "./support/auth";
import { createConfirmedUser } from "./support/local-supabase";

// Protótipo de autenticação: os 8 testes de F3 (início da Fase 4).
// O teste 4 (aba antiga com formulário) e o 7 (links de e-mail) estão em
// outros arquivos; o 8 (build) em tests/build.

test("F3.1 cookies de sessão são HttpOnly, SameSite=Lax e invisíveis a scripts", async ({
  page,
  context,
}) => {
  await signIn(page, await createConfirmedUser());
  const cookies = await sessionCookies(context);
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) {
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Lax");
    // Em HTTP local o Secure fica desligado; em HTTPS ele é forçado
    // (coberto pelo teste unitário de hardenCookieOptions).
    expect(cookie.secure).toBe(false);
  }
  const visible = await page.evaluate(() => document.cookie);
  expect(visible).not.toMatch(/sb-/);
});

test.describe("renovação de sessão", () => {
  test.describe.configure({ mode: "parallel", timeout: 90_000 });

  test("F3.2 após o vencimento, a navegação renova o cookie sem deslogar", async ({
    page,
    context,
  }) => {
    await signIn(page, await createConfirmedUser());
    const before = (await sessionCookies(context)).map((c) => c.value).join("");
    await page.waitForTimeout(WAIT_FOR_REFRESH_MS);
    await page.goto("/contas");
    await expect(page).toHaveURL(/\/contas$/);
    const after = (await sessionCookies(context)).map((c) => c.value).join("");
    expect(after).not.toBe(before);
    for (const cookie of await sessionCookies(context)) expect(cookie.httpOnly).toBe(true);
  });

  test("F3.3 renovações simultâneas não deslogam", async ({ page, context }) => {
    await signIn(page, await createConfirmedUser());
    await page.waitForTimeout(WAIT_FOR_REFRESH_MS);
    const paths = ["/painel", "/contas", "/cartoes", "/metas", "/relatorios", "/movimentacoes"];
    const responses = await Promise.all(
      paths.map((path) => context.request.get(path, { maxRedirects: 0 })),
    );
    for (const response of responses) expect(response.status()).toBe(200);
    // Depois da corrida, a sessão continua válida para uma nova navegação.
    await page.goto("/configuracoes");
    await expect(page).toHaveURL(/\/configuracoes$/);
  });
});

test("F3.5 sair apaga os cookies e o token de renovação deixa de valer", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await signIn(page, await createConfirmedUser());
  const stolen = await sessionCookies(context);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  expect(await sessionCookies(context)).toHaveLength(0);

  // Reenviar o cookie antigo não dá acesso, nem logo depois de sair: o proxy
  // consulta o servidor de autenticação (getUser), que sabe que a sessão acabou.
  await context.addCookies(stolen);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fpainel$/);

  // E continua sem acesso depois que o token entra na margem de renovação.
  await context.clearCookies();
  await context.addCookies(stolen);
  await page.waitForTimeout(WAIT_FOR_REFRESH_MS);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fpainel$/);
});

test("F3.6 Server Action chamada de outro site é recusada (CSRF)", async ({ page, context }) => {
  await signIn(page, await createConfirmedUser());

  // Captura a requisição real do botão "Sair" e impede que ela chegue ao servidor.
  let captured: { headers: Record<string, string>; body: string } | undefined;
  await page.route("**/painel", async (route) => {
    const request = route.request();
    if (request.method() === "POST" && request.headers()["next-action"]) {
      captured = { headers: request.headers(), body: request.postData() ?? "" };
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "Sair" }).click();
  await expect.poll(() => captured).toBeDefined();
  await page.unroute("**/painel");
  if (!captured) throw new Error("Requisição de logout não capturada");

  // Reenvia a mesma ação, com os cookies da pessoa, mas vinda de outro site.
  const forged = await context.request.post("/painel", {
    headers: {
      "Next-Action": captured.headers["next-action"] ?? "",
      "Content-Type": captured.headers["content-type"] ?? "text/plain;charset=UTF-8",
      Origin: "https://site-malicioso.example",
    },
    data: captured.body,
    maxRedirects: 0,
  });
  expect(forged.ok()).toBe(false);

  // A sessão continua ativa: o logout forjado não aconteceu.
  await page.goto("/contas");
  await expect(page).toHaveURL(/\/contas$/);
  expect((await sessionCookies(context)).length).toBeGreaterThan(0);

  // Controle: a mesma requisição vinda do próprio site funciona (o teste é válido).
  const legit = await context.request.post("/painel", {
    headers: {
      "Next-Action": captured.headers["next-action"] ?? "",
      "Content-Type": captured.headers["content-type"] ?? "text/plain;charset=UTF-8",
      Origin: "http://localhost:3100",
    },
    data: captured.body,
    maxRedirects: 0,
  });
  expect(legit.status()).toBeLessThan(400);
  await page.goto("/contas");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fcontas$/);
});
