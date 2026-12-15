import { expect, test, type Page } from "@playwright/test";
import { currentMonthKey } from "@/lib/dates";
import { signIn } from "./support/auth";
import { seedAccount } from "./support/finances";
import { createConfirmedUser, restAsUser } from "./support/local-supabase";

// Receitas e despesas (Fase 6), com dados de TESTE criados por usuários de teste.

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

test.describe("celular", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("despesa registrada em 3 toques: +, valor, registrar", async ({ page }) => {
    const user = await createConfirmedUser();
    await seedAccount(user);
    await signIn(page, user);

    await page.getByRole("button", { name: "Novo lançamento" }).click(); // 1
    const sheet = page.getByRole("dialog", { name: "Novo lançamento" });
    await expect(sheet.getByLabel("Valor")).toBeFocused(); // o campo de valor já vem focado
    await page.keyboard.type("35,90"); // 2: digitar o valor
    await sheet.getByRole("button", { name: "Registrar despesa" }).click(); // 3
    await expect(sheet.getByRole("status")).toHaveText("Despesa registrada.");

    await page.goto("/movimentacoes");
    const item = page.getByRole("button", { name: "Editar Outros" });
    await expect(item).toContainText(brl("-R$ 35,90"));
  });
});

test("sem conta, o lançamento orienta a cadastrar uma conta primeiro", async ({ page }) => {
  await signIn(page, await createConfirmedUser());
  await page.getByRole("button", { name: "Novo lançamento" }).click();
  const sheet = page.getByRole("dialog", { name: "Novo lançamento" });
  await sheet.getByRole("link", { name: "Cadastrar conta" }).click();
  await expect(page).toHaveURL(/\/contas$/);
  await expect(sheet).toBeHidden();

  await page.getByLabel("Nome da conta").fill("Conta principal");
  await page.getByLabel("Banco").fill("Banco de Teste");
  await page.getByLabel("Saldo inicial (R$)").fill("1.000,00");
  await page.getByRole("button", { name: "Cadastrar conta" }).click();
  await expect(page.getByRole("status")).toHaveText('Conta "Conta principal" cadastrada.');
  await expect(page.getByRole("list", { name: "Suas contas" })).toContainText("Conta principal");

  const quick = await openQuickAdd(page);
  await expect(quick.getByLabel("Conta")).toHaveValue(/.+/);
});

test("receita com categoria, pendente, aparece nos totais e no painel", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user);
  await signIn(page, user);

  const sheet = await openQuickAdd(page);
  await sheet.getByRole("radio", { name: "Receita" }).check({ force: true });
  await sheet.getByLabel("Valor").fill("2.500,00");
  await sheet.getByLabel("Descrição").fill("Projeto do site");
  await sheet.getByLabel("Categoria").selectOption({ label: "Freelance" });
  await sheet.getByRole("radio", { name: "Pendente" }).check({ force: true });
  await sheet.getByRole("button", { name: "Registrar receita" }).click();
  await expect(sheet.getByRole("status")).toHaveText("Receita registrada.");
  await sheet.getByRole("button", { name: "Fechar" }).click();

  await page.goto("/movimentacoes");
  const totals = page.getByRole("region", { name: "Totais do filtro" });
  await expect(totals).toContainText(brl("R$ 2.500,00"));
  await expect(page.getByRole("button", { name: "Editar Projeto do site" })).toContainText(
    "Pendente",
  );

  await page.goto("/painel");
  await expect(page.getByRole("region", { name: "Receitas do mês" })).toContainText(
    brl("R$ 2.500,00 ainda a receber"),
  );
  await expect(page.getByRole("region", { name: "Contas a receber" })).toContainText(
    "Projeto do site",
  );
});

test("data sempre em DD/MM/AAAA: máscara, validação e gravação", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user);
  await signIn(page, user);
  const [year, month] = currentMonthKey().split("-");

  const sheet = await openQuickAdd(page);
  await sheet.getByLabel("Valor").fill("12,00");
  await sheet.getByLabel("Descrição").fill("Café");
  const date = sheet.getByLabel("Data", { exact: true });
  await date.fill("");
  await date.pressSequentially("3102" + year);
  await expect(date).toHaveValue(`31/02/${year}`);
  await sheet.getByRole("button", { name: "Registrar despesa" }).click();
  await expect(sheet.getByText("Informe uma data válida, como 31/12/2026.")).toBeVisible();

  await date.fill("");
  await date.pressSequentially(`02${month}${year}`);
  await sheet.getByRole("button", { name: "Registrar despesa" }).click();
  await expect(sheet.getByRole("status")).toHaveText("Despesa registrada.");

  const rest = await restAsUser(user);
  const rows = await rest.select<{ occurred_on: string }>("transactions", "select=occurred_on");
  expect(rows).toEqual([{ occurred_on: `${year}-${month}-02` }]);
});

test("valor inválido é recusado no servidor com mensagem no campo", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user);
  await signIn(page, user);
  const sheet = await openQuickAdd(page);
  await sheet.getByLabel("Valor").fill("abc");
  await sheet.getByRole("button", { name: "Registrar despesa" }).click();
  await expect(sheet.getByText("Informe um valor válido, como 1.250,00.")).toBeVisible();
});

test.describe("lista, edição e exclusão", () => {
  test("edita, marca como paga e exclui com confirmação", async ({ page }) => {
    const user = await createConfirmedUser();
    const accountId = await seedAccount(user);
    const rest = await restAsUser(user);
    const [category] = await rest.select<{ id: string }>("categories", "select=id&name=eq.Moradia");
    await rest.insert("transactions", [
      {
        account_id: accountId,
        type: "expense",
        amount_cents: 150000,
        description: "Aluguel",
        occurred_on: `${currentMonthKey()}-01`,
        status: "pending",
        paid_on: null,
        category_id: category?.id,
      },
    ]);
    await signIn(page, user);
    await page.goto("/movimentacoes");

    // Editar o valor.
    await page.getByRole("button", { name: "Editar Aluguel" }).click();
    let editor = page.getByRole("dialog", { name: "Editar movimentação" });
    await expect(editor.getByLabel("Valor")).toHaveValue("1500,00");
    const [year, month] = currentMonthKey().split("-");
    await expect(editor.getByLabel("Data", { exact: true })).toHaveValue(`01/${month}/${year}`);
    await editor.getByLabel("Valor").fill("1.600,00");
    await editor.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(editor).toBeHidden();
    await expect(page.getByRole("status")).toHaveText("Alterações salvas.");
    await expect(page.getByRole("button", { name: "Editar Aluguel" })).toContainText(
      brl("-R$ 1.600,00"),
    );

    // Marcar como paga.
    await page.getByRole("button", { name: "Editar Aluguel" }).click();
    editor = page.getByRole("dialog", { name: "Editar movimentação" });
    await editor.getByRole("button", { name: "Marcar como paga hoje" }).click();
    await expect(page.getByRole("status")).toHaveText("Marcada como paga.");
    await expect(page.getByRole("button", { name: "Editar Aluguel" })).not.toContainText(
      "Pendente",
    );

    // Excluir: cancelar primeiro, depois confirmar.
    await page.getByRole("button", { name: "Editar Aluguel" }).click();
    editor = page.getByRole("dialog", { name: "Editar movimentação" });
    await editor.getByRole("button", { name: "Excluir" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Excluir esta movimentação?" });
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(confirm).toBeHidden();
    await editor.getByRole("button", { name: "Excluir" }).click();
    await confirm.getByRole("button", { name: "Excluir" }).click();
    await expect(page.getByRole("status")).toHaveText("Movimentação excluída.");
    await expect(page.getByRole("button", { name: "Editar Aluguel" })).toHaveCount(0);
  });

  test("filtros por tipo e busca, mantidos na URL", async ({ page }) => {
    const user = await createConfirmedUser();
    const accountId = await seedAccount(user);
    const rest = await restAsUser(user);
    const categories = await rest.select<{ id: string; name: string }>(
      "categories",
      "select=id,name&name=in.(Salário,Alimentação)",
    );
    const id = (name: string) => categories.find((category) => category.name === name)?.id;
    const date = `${currentMonthKey()}-02`;
    const paid = { status: "paid", paid_on: date, occurred_on: date, account_id: accountId };
    await rest.insert("transactions", [
      {
        ...paid,
        type: "income",
        amount_cents: 500000,
        description: "Salário",
        category_id: id("Salário"),
      },
      {
        ...paid,
        type: "expense",
        amount_cents: 4000,
        description: "Padaria",
        category_id: id("Alimentação"),
      },
      {
        ...paid,
        type: "expense",
        amount_cents: 9000,
        description: "Feira 100% orgânica",
        category_id: id("Alimentação"),
      },
    ]);
    await signIn(page, user);
    await page.goto("/movimentacoes");

    await page.locator("summary", { hasText: "Filtros" }).click();
    await page.getByLabel("Tipo").selectOption("despesa");
    await page.getByRole("button", { name: "Aplicar filtros" }).click();
    await expect(page).toHaveURL(/tipo=despesa/);
    await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(2);
    await expect(page.getByRole("region", { name: "Totais do filtro" })).toContainText(
      brl("R$ 130,00"),
    );

    // "%" na busca é texto literal, não curinga.
    await page.getByLabel("Buscar pela descrição").fill("100%");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Editar Feira 100% orgânica" })).toBeVisible();

    await page.getByRole("link", { name: "Limpar" }).click();
    await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(3);
  });
});

test("não é possível lançar em conta de outro usuário, nem manipulando o formulário", async ({
  page,
}) => {
  const other = await createConfirmedUser();
  const otherAccountId = await seedAccount(other, "Conta alheia");
  const user = await createConfirmedUser();
  await seedAccount(user);
  await signIn(page, user);

  const sheet = await openQuickAdd(page);
  await sheet.getByLabel("Valor").fill("10,00");
  // Troca o valor da opção selecionada pelo id da conta de outra pessoa.
  await sheet.getByLabel("Conta").evaluate((select, id) => {
    const element = select as HTMLSelectElement;
    const option = element.options[element.selectedIndex];
    if (option) option.value = id;
  }, otherAccountId);
  await sheet.getByRole("button", { name: "Registrar despesa" }).click();
  await expect(sheet.getByRole("alert")).toHaveText(
    "Conta ou categoria inválida. Atualize a página e tente de novo.",
  );

  const rest = await restAsUser(other);
  expect(await rest.select("transactions", "select=id")).toHaveLength(0);
});

test("categorias personalizadas: criar, usar, arquivar e excluir", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user);
  await signIn(page, user);

  await page.goto("/configuracoes");
  await page.getByRole("link", { name: "Categorias" }).click();
  await expect(page).toHaveURL(/\/configuracoes\/categorias$/);

  await page.locator("#nova-categoria-nome").fill("Pets");
  await page.getByRole("radio", { name: "Cor amarelo" }).check({ force: true });
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(page.getByRole("status").first()).toHaveText('Categoria "Pets" criada.');

  // Nome repetido no mesmo tipo é recusado.
  await page.locator("#nova-categoria-nome").fill("pets");
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(page.getByText("Já existe uma categoria com esse nome.")).toBeVisible();

  let sheet = await openQuickAdd(page);
  await expect(sheet.getByLabel("Categoria").locator("option", { hasText: "Pets" })).toHaveCount(1);
  await sheet.getByRole("button", { name: "Fechar" }).click();

  await page.getByRole("button", { name: "Arquivar Pets" }).click();
  await expect(page.getByText(/Categoria arquivada/)).toBeVisible();
  sheet = await openQuickAdd(page);
  await expect(sheet.getByLabel("Categoria").locator("option", { hasText: "Pets" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Fechar" }).click();

  await page.getByRole("button", { name: "Excluir Pets" }).click();
  await page
    .getByRole("alertdialog", { name: 'Excluir "Pets"?' })
    .getByRole("button", { name: "Excluir" })
    .click();
  await expect(page.getByText("Categoria excluída.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar Pets" })).toHaveCount(0);

  // Categorias padrão não têm botão de excluir.
  await expect(page.getByRole("button", { name: "Excluir Moradia" })).toHaveCount(0);
});
