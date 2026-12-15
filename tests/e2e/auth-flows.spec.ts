import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import {
  createConfirmedUser,
  latestEmailLink,
  newEmail,
  passwordLogin,
  supabaseDefaultLink,
} from "./support/local-supabase";

test.describe("proteção de rotas", () => {
  test("sem login, a área logada leva ao login e volta ao destino depois", async ({ page }) => {
    const user = await createConfirmedUser();
    await page.goto("/contas");
    await expect(page).toHaveURL(/\/entrar\?next=%2Fcontas$/);
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Senha").fill(user.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/contas$/);
  });

  test("a raiz leva ao login sem parâmetro extra", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test("o parâmetro next não leva para outro site", async ({ page }) => {
    const user = await createConfirmedUser();
    await page.goto("/entrar?next=//evil.example/roubo");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Senha").fill(user.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/localhost:3100\/painel$/);
  });

  test("quem já entrou não vê a tela de login", async ({ page }) => {
    await signIn(page, await createConfirmedUser());
    await page.goto("/entrar");
    await expect(page).toHaveURL(/\/painel$/);
  });
});

test.describe("login", () => {
  test("senha errada mostra mensagem genérica", async ({ page }) => {
    const user = await createConfirmedUser();
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Senha").fill("senha-errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "E-mail ou senha incorretos.",
    );
  });

  test("e-mail inexistente mostra a mesma mensagem", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(newEmail("ninguem"));
    await page.getByLabel("Senha").fill("qualquer-senha-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "E-mail ou senha incorretos.",
    );
  });

  test("valida os campos no servidor", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill("nao-e-email");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
    await expect(page.getByText("Informe sua senha.")).toBeVisible();
  });
});

test("cadastro: confirmação por e-mail aberta em outro navegador (F3, teste 7)", async ({
  page,
  browser,
}) => {
  const email = newEmail("cadastro");
  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill("Maria Teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-segura-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Enviamos um link de confirmação",
  );

  // Antes de confirmar, não entra.
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-segura-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Confirme seu e-mail");

  const link = await latestEmailLink(email);
  expect(link).toMatch(/^http:\/\/localhost:3100\/auth\/confirm\?token_hash=.+&type=email$/);

  const otherBrowser = await browser.newContext();
  const otherPage = await otherBrowser.newPage();
  await otherPage.goto(link);
  await expect(otherPage).toHaveURL(/\/painel$/);
  await otherBrowser.close();
});

test("recuperação de senha com link aberto em outro navegador (F3, teste 7)", async ({
  page,
  browser,
}) => {
  const user = await createConfirmedUser();
  await page.goto("/recuperar-senha");
  await page.getByLabel("E-mail").fill(user.email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("enviamos um link");

  const link = await latestEmailLink(user.email);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  await expect(otherPage).toHaveURL(/\/redefinir-senha$/);
  await otherPage.getByLabel("Nova senha", { exact: true }).fill("nova-senha-segura-1");
  await otherPage.getByLabel("Repita a nova senha").fill("nova-senha-segura-1");
  await otherPage.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(otherPage).toHaveURL(/\/painel$/);
  await other.close();

  // A senha antiga deixa de funcionar; a nova funciona.
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(user.email);
  await page.getByLabel("Senha").fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
  await signIn(page, { ...user, password: "nova-senha-segura-1" });
});

test("pedido de recuperação para e-mail inexistente responde igual", async ({ page }) => {
  await page.goto("/recuperar-senha");
  await page.getByLabel("E-mail").fill(newEmail("ninguem"));
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Se houver uma conta");
});

test("link de confirmação inválido avisa no login", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=invalido&type=email");
  await expect(page).toHaveURL(/\/entrar\?erro=link-invalido$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("inválido ou já expirou");
});

// Modelo de e-mail padrão do Supabase (P11, D-74): o link passa pelo Supabase e
// volta com um código PKCE, que só vale no navegador que fez o pedido.
test.describe("links do modelo padrão do Supabase", () => {
  async function signUpAndGetLink(page: Page) {
    const email = newEmail("padrao");
    await page.goto("/cadastro");
    await page.getByLabel("Nome").fill("Teste Padrão");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill("senha-segura-123");
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Enviamos um link");
    const link = supabaseDefaultLink(await latestEmailLink(email), "signup");
    return { email, link };
  }

  async function requestRecoveryLink(page: Page) {
    const user = await createConfirmedUser();
    await page.goto("/recuperar-senha");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByRole("button", { name: "Enviar link" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("enviamos um link");
    const custom = await latestEmailLink(user.email);
    expect(custom).toMatch(/^http:\/\/localhost:3100\/auth\/confirm\/recuperacao\?token_hash=/);
    return { user, link: supabaseDefaultLink(custom, "recovery") };
  }

  test("cadastro confirmado no mesmo navegador entra direto", async ({ page }) => {
    const { link } = await signUpAndGetLink(page);
    await page.goto(link);
    await expect(page).toHaveURL(/localhost:3100\/painel$/);
  });

  test("cadastro confirmado em outro navegador pede a senha", async ({ page, browser }) => {
    const { email, link } = await signUpAndGetLink(page);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(link);
    await expect(otherPage).toHaveURL(/\/entrar\?aviso=email-confirmado$/);
    await expect(otherPage.getByRole("main").getByRole("status")).toHaveText(
      "Seu e-mail foi confirmado. Entre com sua senha.",
    );
    await otherPage.getByLabel("E-mail").fill(email);
    await otherPage.getByLabel("Senha").fill("senha-segura-123");
    await otherPage.getByRole("button", { name: "Entrar" }).click();
    await expect(otherPage).toHaveURL(/\/painel$/);
    await other.close();
  });

  test("nova senha pelo link no mesmo navegador", async ({ page }) => {
    const { user, link } = await requestRecoveryLink(page);
    await page.goto(link);
    await expect(page).toHaveURL(/\/redefinir-senha$/);
    await page.getByLabel("Nova senha", { exact: true }).fill("nova-senha-padrao-1");
    await page.getByLabel("Repita a nova senha").fill("nova-senha-padrao-1");
    await page.getByRole("button", { name: "Salvar nova senha" }).click();
    await expect(page).toHaveURL(/\/painel$/);
    const login = await passwordLogin(user.email, "nova-senha-padrao-1");
    expect(login.status).toBe(200);
  });

  test("link de nova senha em outro navegador não abre sessão", async ({ page, browser }) => {
    const { user, link } = await requestRecoveryLink(page);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(link);
    await expect(otherPage).toHaveURL(/\/entrar\?erro=link-outro-navegador$/);
    await expect(otherPage.getByRole("main").getByRole("alert")).toContainText("mesmo navegador");
    await otherPage.goto("/redefinir-senha");
    await expect(otherPage).toHaveURL(/\/entrar/);
    await other.close();
    expect((await passwordLogin(user.email, user.password)).status).toBe(200);
  });

  test("link vencido ou já usado avisa no login", async ({ page, browser }) => {
    const { link } = await signUpAndGetLink(page);
    await page.goto(link);
    await expect(page).toHaveURL(/\/painel$/);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(link);
    // O Supabase devolve o erro também no fragmento (#error=...), que o navegador mantém.
    await expect(otherPage).toHaveURL(/\/entrar\?erro=link-invalido(#.*)?$/);
    await expect(otherPage.getByRole("main").getByRole("alert")).toContainText(
      "inválido ou já expirou",
    );
    await other.close();
  });
});
