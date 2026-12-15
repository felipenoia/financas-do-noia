import { expect, test } from "@playwright/test";
import { signIn, WAIT_FOR_REFRESH_MS } from "./support/auth";
import { createConfirmedUser } from "./support/local-supabase";

test("o perfil mostra o nome do cadastro e salva alterações", async ({ page }) => {
  const user = await createConfirmedUser("Ana Cadastro");
  await signIn(page, user);
  await page.goto("/configuracoes");
  await expect(page.getByLabel("Nome")).toHaveValue("Ana Cadastro");
  await expect(page.getByText(`E-mail: ${user.email}`)).toBeVisible();

  await page.getByLabel("Nome").fill("Ana Alterada");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Dados salvos.");
  await page.reload();
  await expect(page.getByLabel("Nome")).toHaveValue("Ana Alterada");
});

test("F3.4 aba antiga: depois do vencimento, o formulário renova a sessão e salva", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signIn(page, await createConfirmedUser("Antes"));
  await page.goto("/configuracoes");
  await expect(page.getByLabel("Nome")).toHaveValue("Antes");

  // A página fica aberta até o token de acesso entrar na margem de renovação.
  await page.waitForTimeout(WAIT_FOR_REFRESH_MS);
  await page.getByLabel("Nome").fill("Depois");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Dados salvos.");

  await page.reload();
  await expect(page).toHaveURL(/\/configuracoes$/);
  await expect(page.getByLabel("Nome")).toHaveValue("Depois");
});

test("nome vazio é recusado no servidor", async ({ page }) => {
  await signIn(page, await createConfirmedUser());
  await page.goto("/configuracoes");
  await page.getByLabel("Nome").fill("   ");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Informe seu nome.")).toBeVisible();
});

test("trocar senha exige a senha atual correta", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user);
  await page.goto("/configuracoes");
  // A seção de exclusão de conta também tem "Senha atual": o teste fica na seção Senha.
  const section = page.getByRole("region", { name: "Senha", exact: true });

  await section.getByLabel("Senha atual").fill("senha-errada-123");
  await section.getByLabel("Nova senha", { exact: true }).fill("outra-senha-123");
  await section.getByLabel("Repita a nova senha").fill("outra-senha-123");
  await section.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page.getByText("A senha atual está incorreta.")).toBeVisible();

  await section.getByLabel("Senha atual").fill(user.password);
  await section.getByLabel("Nova senha", { exact: true }).fill("outra-senha-123");
  await section.getByLabel("Repita a nova senha").fill("outra-senha-123");
  await section.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Senha alterada.");
});

test("sair de todos os aparelhos encerra as outras sessões", async ({ page, browser }) => {
  const user = await createConfirmedUser();
  await signIn(page, user);
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, user);

  await page.goto("/configuracoes");
  await page.getByRole("button", { name: "Sair de todos os aparelhos" }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await otherPage.goto("/contas");
  await expect(otherPage).toHaveURL(/\/entrar\?next=%2Fcontas$/);
  await other.close();
});
