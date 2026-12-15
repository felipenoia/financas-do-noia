import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { seedAccount } from "./support/finances";
import { createConfirmedUser, restAsUser } from "./support/local-supabase";

// Contas bancárias e transferências (Fase 7), com dados de TESTE criados por
// usuários de teste.

function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

async function openQuickAdd(page: Page) {
  await page.getByRole("button", { name: "Novo lançamento" }).click();
  const sheet = page.getByRole("dialog", { name: "Novo lançamento" });
  await expect(sheet.getByLabel("Valor")).toBeVisible();
  return sheet;
}

function accountRow(page: Page, name: string) {
  return page
    .getByRole("list", { name: "Suas contas" })
    .getByRole("link", { name: new RegExp(name) });
}

test("transferência muda o saldo das duas contas e não entra nos totais", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente", 100000);
  await seedAccount(user, "Poupança", 0);
  await signIn(page, user);

  const sheet = await openQuickAdd(page);
  await sheet.getByRole("radio", { name: "Transferência" }).check({ force: true });
  await sheet.getByLabel("Valor").fill("300,00");
  await sheet.getByLabel("De (sai da conta)").selectOption({ label: "Corrente" });
  await sheet.getByLabel("Para (entra na conta)").selectOption({ label: "Poupança" });
  await sheet.getByRole("button", { name: "Registrar transferência" }).click();
  await expect(sheet.getByRole("status")).toHaveText("Transferência registrada.");
  await sheet.getByRole("button", { name: "Fechar" }).click();

  await page.goto("/contas");
  await expect(accountRow(page, "Corrente")).toContainText(brl("R$ 700,00"));
  await expect(accountRow(page, "Poupança")).toContainText(brl("R$ 300,00"));
  await expect(page.getByRole("region", { name: "Saldo total das contas" })).toContainText(
    brl("R$ 1.000,00"),
  );

  await page.goto("/movimentacoes");
  const item = page.getByRole("button", { name: "Editar Transferência" });
  await expect(item).toContainText("Corrente → Poupança");
  const totals = page.getByRole("region", { name: "Totais do filtro" });
  await expect(totals).toContainText(brl("R$ 0,00"));

  await page.goto("/movimentacoes?tipo=transferencia");
  await expect(page.getByRole("button", { name: "Editar Transferência" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Totais do filtro" })).toHaveCount(0);
});

test("mesma conta na origem e no destino é recusada", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente");
  await seedAccount(user, "Poupança");
  await signIn(page, user);

  const sheet = await openQuickAdd(page);
  await sheet.getByRole("radio", { name: "Transferência" }).check({ force: true });
  await sheet.getByLabel("Valor").fill("10,00");
  await sheet.getByLabel("De (sai da conta)").selectOption({ label: "Corrente" });
  await sheet.getByLabel("Para (entra na conta)").selectOption({ label: "Corrente" });
  await sheet.getByRole("button", { name: "Registrar transferência" }).click();
  await expect(sheet.getByText("Escolha contas diferentes para origem e destino.")).toBeVisible();
});

test("com uma conta só, a transferência orienta a cadastrar outra", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente");
  await signIn(page, user);

  const sheet = await openQuickAdd(page);
  await sheet.getByRole("radio", { name: "Transferência" }).check({ force: true });
  await expect(sheet).toContainText("cadastre pelo menos duas contas");
});

test("extrato da conta mostra a transferência como saída e permite editar e excluir", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  const from = await seedAccount(user, "Corrente", 50000);
  const to = await seedAccount(user, "Carteira");
  const rest = await restAsUser(user);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );
  await rest.insert("transactions", [
    {
      account_id: from,
      destination_account_id: to,
      type: "transfer",
      amount_cents: 12000,
      description: "Saque",
      occurred_on: today,
      status: "paid",
      paid_on: today,
    },
  ]);
  await signIn(page, user);

  await page.goto(`/contas/${from}`);
  await expect(page.getByRole("heading", { level: 1, name: "Corrente" })).toBeVisible();
  const summary = page.getByRole("region", { name: "Resumo da conta" });
  await expect(summary).toContainText(brl("R$ 380,00"));
  await expect(page.getByRole("button", { name: "Editar Saque" })).toContainText(brl("-R$ 120,00"));

  await page.goto(`/contas/${to}`);
  await expect(page.getByRole("button", { name: "Editar Saque" })).toContainText(brl("R$ 120,00"));

  // Editar a transferência muda os dois lados.
  await page.getByRole("button", { name: "Editar Saque" }).click();
  const editor = page.getByRole("dialog", { name: "Editar transferência" });
  await editor.getByLabel("Valor").fill("100,00");
  await editor.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("status")).toHaveText("Alterações salvas.");
  await expect(page.getByRole("region", { name: "Resumo da conta" })).toContainText(
    brl("R$ 100,00"),
  );
  await page.goto(`/contas/${from}`);
  await expect(page.getByRole("region", { name: "Resumo da conta" })).toContainText(
    brl("R$ 400,00"),
  );

  // Excluir some com os dois lados.
  await page.getByRole("button", { name: "Editar Saque" }).click();
  await page
    .getByRole("dialog", { name: "Editar transferência" })
    .getByRole("button", { name: "Excluir" })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByRole("status")).toHaveText("Movimentação excluída.");
  await expect(page.getByRole("region", { name: "Resumo da conta" })).toContainText(
    brl("R$ 500,00"),
  );
});

test("editar conta recalcula o saldo", async ({ page }) => {
  const user = await createConfirmedUser();
  const id = await seedAccount(user, "Corrente", 10000);
  await signIn(page, user);

  await page.goto(`/contas/${id}`);
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Editar conta" });
  await expect(editor.getByLabel("Saldo inicial (R$)")).toHaveValue("100,00");
  await editor.getByLabel("Nome da conta").fill("Conta salário");
  await editor.getByLabel("Saldo inicial (R$)").fill("-50,00");
  await editor.getByRole("button", { name: "Salvar alterações" }).click();
  const summary = page.getByRole("region", { name: "Resumo da conta" });
  await expect(summary.getByRole("status")).toHaveText("Conta atualizada.");
  await expect(editor).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Conta salário" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resumo da conta" })).toContainText(
    brl("-R$ 50,00"),
  );
});

test("arquivar tira a conta dos lançamentos; reativar devolve", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente");
  const old = await seedAccount(user, "Conta antiga", 2500);
  await signIn(page, user);

  await page.goto(`/contas/${old}`);
  await page.getByRole("button", { name: "Arquivar" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("deixa de entrar no saldo total");
  await confirm.getByRole("button", { name: "Arquivar" }).click();
  await expect(page.getByRole("status")).toHaveText("Conta arquivada.");

  const sheet = await openQuickAdd(page);
  await expect(sheet.getByLabel("Conta").locator("option")).toHaveText(["Corrente"]);
  await sheet.getByRole("button", { name: "Fechar" }).click();

  await page.goto("/contas");
  await expect(accountRow(page, "Conta antiga")).toHaveCount(0);
  await page.getByText("Arquivadas (1)").click();
  await page
    .getByRole("list", { name: "Contas arquivadas" })
    .getByRole("link", { name: /Conta antiga/ })
    .click();
  await page.getByRole("button", { name: "Reativar" }).click();
  await expect(page.getByRole("status")).toHaveText("Conta reativada.");

  const again = await openQuickAdd(page);
  await expect(again.getByLabel("Conta").locator("option")).toHaveText([
    "Corrente",
    "Conta antiga",
  ]);
});

test("conta com movimentações não pode ser excluída; conta vazia pode", async ({ page }) => {
  const user = await createConfirmedUser();
  const used = await seedAccount(user, "Corrente");
  const empty = await seedAccount(user, "Criada por engano");
  const rest = await restAsUser(user);
  const [category] = await rest.select<{ id: string }>(
    "categories",
    "select=id&kind=eq.expense&limit=1",
  );
  await rest.insert("transactions", [
    {
      account_id: used,
      type: "expense",
      amount_cents: 1000,
      description: "Café",
      occurred_on: "2026-12-01",
      status: "paid",
      paid_on: "2026-12-01",
      category_id: category?.id,
    },
  ]);
  await signIn(page, user);

  await page.goto(`/contas/${used}`);
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(
    page.getByRole("region", { name: "Resumo da conta" }).getByRole("alert"),
  ).toContainText("Arquive a conta");

  await page.goto(`/contas/${empty}`);
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page).toHaveURL(/\/contas$/);
  await expect(accountRow(page, "Criada por engano")).toHaveCount(0);
});

test("conta de outra pessoa não abre", async ({ page }) => {
  const owner = await createConfirmedUser();
  const id = await seedAccount(owner, "Conta da outra pessoa");
  await signIn(page, await createConfirmedUser());

  // A página responde em streaming, então o "não encontrada" chega no corpo.
  await page.goto(`/contas/${id}`);
  await expect(page.getByText("Página não encontrada")).toBeVisible();
  await expect(page.getByText("Conta da outra pessoa")).toHaveCount(0);
});

test("movimentação de conta arquivada continua editável sem trocar de conta", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente");
  const old = await seedAccount(user, "Conta antiga");
  const rest = await restAsUser(user);
  const [category] = await rest.select<{ id: string }>(
    "categories",
    "select=id&kind=eq.expense&name=eq.Lazer",
  );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );
  await rest.insert("transactions", [
    {
      account_id: old,
      type: "expense",
      amount_cents: 4000,
      description: "Cinema",
      occurred_on: today,
      status: "paid",
      paid_on: today,
      category_id: category?.id,
    },
  ]);
  await signIn(page, user);
  await page.goto(`/contas/${old}`);
  await page.getByRole("button", { name: "Arquivar" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Arquivar" }).click();
  await expect(
    page.getByRole("region", { name: "Resumo da conta" }).getByRole("status"),
  ).toHaveText("Conta arquivada.");

  await page.goto("/movimentacoes");
  await page.getByRole("button", { name: "Editar Cinema" }).click();
  const editor = page.getByRole("dialog", { name: "Editar movimentação" });
  const account = editor.getByLabel("Conta");
  await expect(account.locator("option:checked")).toHaveText("Conta antiga (arquivada)");
  await editor.getByLabel("Descrição").fill("Cinema com amigos");
  await editor.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("button", { name: "Editar Cinema com amigos" })).toContainText(
    "Conta antiga",
  );
});
