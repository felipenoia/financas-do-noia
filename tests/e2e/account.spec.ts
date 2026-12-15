import { expect, test, type Page } from "@playwright/test";
import { todayIso } from "@/lib/dates";
import { signIn } from "./support/auth";
import { PRIVATE_TABLES, seedAllTables } from "./support/finances";
import {
  adminSelect,
  anonRequest,
  callDeleteFunction,
  createConfirmedUser,
  passwordLogin,
} from "./support/local-supabase";

// Fase 12: exportação dos dados (P7) e exclusão de conta pela Edge Function
// (T1, F4). Dados de TESTE, criados por usuários de teste.

function deleteSection(page: Page) {
  return page.getByRole("region", { name: "Excluir minha conta" });
}

async function rowsLeft(userId: string) {
  let total = 0;
  for (const table of PRIVATE_TABLES) {
    const column = table === "profiles" ? "id" : "user_id";
    total += (await adminSelect(table, `select=id&${column}=eq.${userId}`)).length;
  }
  return total;
}

test("exporta tudo em JSON e as movimentações em CSV, só com os próprios dados", async ({
  page,
}) => {
  const owner = await seedAllTables(await createConfirmedUser("Dona dos dados"));
  const other = await seedAllTables(await createConfirmedUser("Outra pessoa"));
  // Texto que uma planilha executaria como fórmula, se não fosse protegido.
  const [account] = await owner.rest.select<{ id: string }>("accounts", "select=id");
  const [category] = await owner.rest.select<{ id: string }>(
    "categories",
    "select=id&name=eq.Alimenta%C3%A7%C3%A3o",
  );
  await owner.rest.insert("transactions", [
    {
      account_id: account?.id,
      category_id: category?.id,
      type: "expense",
      amount_cents: 123456,
      description: '=HYPERLINK("http://exemplo.test";"clique")',
      occurred_on: todayIso(),
      status: "pending",
    },
  ]);

  await signIn(page, owner.user);
  await page.goto("/configuracoes");
  const exportSection = page.getByRole("region", { name: "Exportar meus dados" });
  const [jsonDownload] = await Promise.all([
    page.waitForEvent("download"),
    exportSection.getByRole("link", { name: /Tudo \(JSON\)/ }).click(),
  ]);
  expect(jsonDownload.suggestedFilename()).toMatch(/^financas-do-noia-\d{4}-\d{2}-\d{2}\.json$/);
  const json = JSON.parse(
    await (
      await jsonDownload.createReadStream()
    )
      .toArray()
      .then((c) => Buffer.concat(c).toString()),
  ) as Record<string, unknown>;
  for (const table of PRIVATE_TABLES) expect(Array.isArray(json[table]), table).toBe(true);
  const text = JSON.stringify(json);
  for (const id of Object.values(owner.ids)) expect(text).toContain(id);
  for (const id of Object.values(other.ids)) expect(text).not.toContain(id);
  expect(json["sobre"]).toMatchObject({ aplicativo: "Finanças do Noia", email: owner.user.email });

  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    exportSection.getByRole("link", { name: /Movimentações \(CSV\)/ }).click(),
  ]);
  const csv = await (
    await csvDownload.createReadStream()
  )
    .toArray()
    .then((chunks) => Buffer.concat(chunks).toString("utf8"));
  expect(csv.startsWith("﻿Data;Tipo;Descrição;Categoria;Conta ou cartão;Valor (R$)")).toBe(true);
  expect(csv).toContain(`"'=HYPERLINK(""http://exemplo.test"";""clique"")"`);
  expect(csv).toContain(";-1.234,56;Pendente;");
  expect(csv).toContain("Compra no cartão");
  expect(csv).toContain("Despesa secreta A");
  for (const id of Object.values(other.ids)) expect(csv).not.toContain(id);

  const unknown = await page.context().request.get("/configuracoes/exportar/xml");
  expect(unknown.status()).toBe(404);
});

test("sem login, a exportação leva ao login", async ({ request }) => {
  for (const format of ["json", "csv"]) {
    const response = await request.get(`/configuracoes/exportar/${format}`, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers()["location"]).toContain("/entrar");
  }
});

test("excluir a conta exige a senha e a palavra EXCLUIR, e apaga tudo", async ({ page }) => {
  const owner = await seedAllTables(await createConfirmedUser("Quem vai sair"));
  const other = await seedAllTables(await createConfirmedUser("Quem fica"));
  const otherRowsBefore = await rowsLeft(other.user.id);
  // Tokens guardados antes da exclusão, para o teste dedicado de F4.
  const tokens = await passwordLogin(owner.user.email, owner.user.password);

  await signIn(page, owner.user);
  await page.goto("/configuracoes");
  const section = deleteSection(page);
  const confirm = section.getByLabel("Digite EXCLUIR para confirmar");

  // Palavra errada: nada acontece.
  await section.getByLabel("Senha atual").fill(owner.user.password);
  await confirm.fill("excluir");
  await section.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(section.getByText("Digite EXCLUIR, em letras maiúsculas")).toBeVisible();

  // Senha errada: a função recusa e nada é apagado.
  await section.getByLabel("Senha atual").fill("senha-errada-123");
  await confirm.fill("EXCLUIR");
  await section.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(section.getByText("Senha incorreta. Nada foi apagado.")).toBeVisible();
  expect(await rowsLeft(owner.user.id)).toBeGreaterThan(PRIVATE_TABLES.length - 1);

  // Senha certa: conta apagada e página de confirmação.
  await section.getByLabel("Senha atual").fill(owner.user.password);
  await confirm.fill("EXCLUIR");
  await section.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(page).toHaveURL(/\/conta-excluida$/);
  await expect(page.getByRole("heading", { name: "Conta excluída" })).toBeVisible();

  // Nenhuma linha sobrou, e os dados da outra pessoa continuam lá.
  expect(await rowsLeft(owner.user.id)).toBe(0);
  expect(await rowsLeft(other.user.id)).toBe(otherRowsBefore);

  // Sem sessão neste navegador.
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar/);
  // Não entra mais com a senha antiga.
  expect((await passwordLogin(owner.user.email, owner.user.password)).status).toBe(400);

  // F4, teste dedicado: o token de acesso guardado não lê, não grava, não
  // renova e não troca a senha.
  const token = tokens.accessToken ?? "";
  const read = await anonRequest("GET", "/rest/v1/accounts?select=id", undefined, token);
  expect(read.status === 200 ? read.body : []).toEqual([]);
  const insert = await anonRequest(
    "POST",
    "/rest/v1/financial_goals",
    { name: "Depois de excluir", target_cents: 100 },
    token,
  );
  expect(insert.status).toBeGreaterThanOrEqual(400);
  const refresh = await anonRequest("POST", "/auth/v1/token?grant_type=refresh_token", {
    refresh_token: tokens.refreshToken,
  });
  expect(refresh.status).toBeGreaterThanOrEqual(400);
  const changePassword = await anonRequest(
    "PUT",
    "/auth/v1/user",
    { password: `nova-${owner.user.password}` },
    token,
  );
  expect(changePassword.status).toBeGreaterThanOrEqual(400);

  // Repetir a exclusão (resposta perdida, clique duplo) responde sucesso.
  const again = await callDeleteFunction(token, { password: owner.user.password });
  expect(again).toEqual({ status: 200, body: { status: "deleted" } });
});

test("a função de exclusão não aceita id: cada token só apaga a própria conta", async () => {
  const victim = await createConfirmedUser("Alvo");
  const attacker = await createConfirmedUser("Atacante");
  const attackerLogin = await passwordLogin(attacker.email, attacker.password);
  const token = attackerLogin.accessToken ?? "";

  // Id e e-mail de outra pessoa no corpo são ignorados; a senha de A não serve.
  const withVictim = await callDeleteFunction(token, {
    password: victim.password,
    user_id: victim.id,
    id: victim.id,
    email: victim.email,
  });
  expect(withVictim).toEqual({ status: 403, body: { status: "wrong_password" } });
  expect(await adminSelect("profiles", `select=id&id=eq.${victim.id}`)).toHaveLength(1);

  // Sem token válido o Supabase recusa antes de a função rodar.
  const forged = await callDeleteFunction(`${token.slice(0, -4)}abcd`, {
    password: attacker.password,
  });
  expect(forged.status).toBe(401);
  const noBody = await callDeleteFunction(token, "texto");
  expect(noBody.status).toBe(400);
  expect(await adminSelect("profiles", `select=id&id=eq.${attacker.id}`)).toHaveLength(1);
});
