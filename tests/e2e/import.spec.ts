import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { seedAccount } from "./support/finances";
import { createConfirmedUser, restAsUser } from "./support/local-supabase";

// Importação de extratos (Fase 8) com arquivos de TESTE de dados fictícios.

const OFX = join(__dirname, "../fixtures/import/extrato-teste.ofx");
const CSV = join(__dirname, "../fixtures/import/extrato-teste.csv");

function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

async function readFile(page: Page, path: string, account?: string) {
  await page.goto("/importar");
  if (account) await page.getByLabel("Extrato de").selectOption({ label: account });
  await page.getByLabel("Arquivo OFX ou CSV").setInputFiles(path);
  await page.getByRole("button", { name: "Ler arquivo" }).click();
}

function previewList(page: Page) {
  return page.getByRole("list", { name: "Movimentações do arquivo" });
}

test("OFX: prévia, categorias, confirmação e reimportação sem duplicar", async ({ page }) => {
  const user = await createConfirmedUser();
  const accountId = await seedAccount(user, "Corrente");
  await signIn(page, user);

  await readFile(page, OFX);
  await expect(previewList(page).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByLabel("Descrição da linha 2")).toHaveValue("PADARIA PÃO QUENTE");
  await expect(page.getByLabel("Descrição da linha 3")).toHaveValue("ALUGUEL & CONDOMINIO");

  // Sem histórico, nenhuma categoria é sugerida: a confirmação exige escolher.
  await page.getByRole("button", { name: "Importar 3 movimentações" }).click();
  await expect(
    page.getByRole("region", { name: "Prévia da importação" }).getByRole("alert"),
  ).toContainText("Escolha a categoria das 3 linhas");
  await page.getByLabel("Categoria da linha 1").selectOption({ label: "Salário" });
  await page.getByRole("button", { name: 'Usar "Outros" nas sem categoria' }).click();
  await expect(page.getByLabel("Categoria da linha 2")).toHaveText(/Outros/);
  await page.getByRole("button", { name: "Importar 3 movimentações" }).click();
  await expect(page.getByRole("status").first()).toHaveText("3 movimentações importadas.");

  await page.goto(`/contas/${accountId}`);
  await expect(page.getByRole("region", { name: "Resumo da conta" })).toContainText(
    brl("R$ 3.214,10"),
  );

  // O mesmo arquivo de novo: aviso, linhas desmarcadas e nada para importar.
  await readFile(page, OFX);
  await expect(page.getByText("Este mesmo arquivo já foi importado nesta conta")).toBeVisible();
  await expect(previewList(page).getByText("Já importada nesta conta.")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Importar 0 movimentações" })).toBeVisible();

  // Mesmo forçando a marcação, o banco não grava o FITID repetido.
  await page.getByRole("checkbox", { name: /SALARIO EMPRESA TESTE/ }).check();
  await page.getByLabel("Categoria da linha 1").selectOption({ label: "Salário" });
  await page.getByRole("button", { name: "Importar 1 movimentação" }).click();
  await expect(
    page.getByRole("region", { name: "Prévia da importação" }).getByRole("alert"),
  ).toContainText("já estão nesta conta");

  await page.goto("/importar");
  await expect(page.getByRole("list", { name: "Importações" }).getByRole("listitem")).toHaveCount(
    1,
  );
});

test("CSV: mapeamento de colunas, edição e linhas ignoradas; mapeamento lembrado", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente");
  await signIn(page, user);

  await readFile(page, CSV);
  const mapping = page.getByRole("region", { name: "Colunas do CSV" });
  await expect(mapping.getByLabel("Data")).toHaveValue("0");
  await expect(mapping.getByLabel("Descrição")).toHaveValue("1");
  await expect(mapping.getByLabel("Valor (negativo = saída)")).toHaveValue("2");
  await expect(mapping.getByRole("columnheader", { name: "Histórico" })).toBeVisible();
  await mapping.getByRole("button", { name: "Ver prévia" }).click();

  await expect(previewList(page).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("2 linhas do arquivo foram ignoradas")).toBeVisible();
  await page.getByLabel("Descrição da linha 4").fill("Pagamento cliente");
  await page.getByLabel("Categoria da linha 4").selectOption({ label: "Freelance" });
  await page.getByLabel("Categoria da linha 5").selectOption({ label: "Alimentação" });
  await page.getByRole("checkbox", { name: /Farmácia/ }).uncheck();
  await page.getByRole("button", { name: "Importar 2 movimentações" }).click();
  await expect(page.getByRole("status").first()).toHaveText("2 movimentações importadas.");

  await page.goto("/movimentacoes");
  await expect(page.getByRole("button", { name: "Editar Pagamento cliente" })).toContainText(
    brl("R$ 1.200,50"),
  );
  await expect(page.getByRole("button", { name: /Farmácia/ })).toHaveCount(0);

  // Segunda vez: a categoria vem sugerida pelo histórico.
  await readFile(page, CSV);
  await page
    .getByRole("region", { name: "Colunas do CSV" })
    .getByRole("button", { name: "Ver prévia" })
    .click();
  await expect(page.getByLabel("Categoria da linha 5")).toHaveValue(/.+/);
  await expect(previewList(page).getByText(/Possível duplicata/)).toHaveCount(1);
});

test("desfazer remove o que não foi alterado e mantém o que foi", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente");
  await signIn(page, user);

  await readFile(page, OFX);
  await page.getByRole("button", { name: 'Usar "Outros" nas sem categoria' }).click();
  await page.getByLabel("Categoria da linha 1").selectOption({ label: "Salário" });
  await page.getByRole("button", { name: "Importar 3 movimentações" }).click();
  await expect(page.getByRole("status").first()).toHaveText("3 movimentações importadas.");

  await page.goto("/movimentacoes");
  await page.getByRole("button", { name: "Editar PADARIA PÃO QUENTE" }).click();
  const editor = page.getByRole("dialog", { name: "Editar movimentação" });
  await editor.getByLabel("Descrição").fill("Padaria do bairro");
  await editor.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("button", { name: "Editar Padaria do bairro" })).toBeVisible();

  await page.goto("/importar");
  const history = page.getByRole("list", { name: "Importações" });
  await history.getByRole("button", { name: "Desfazer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Desfazer" }).click();
  await expect(
    page.getByText("2 removidas, 1 mantidas porque você as alterou.").first(),
  ).toBeVisible();

  await page.goto("/movimentacoes");
  await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Editar Padaria do bairro" })).toBeVisible();

  await page.goto("/importar");
  await page.getByRole("button", { name: "Remover as 1 mantidas" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remover" }).click();
  await expect(page.getByText("1 movimentações mantidas foram removidas.")).toBeVisible();
  await page.goto("/movimentacoes");
  await expect(page.getByRole("button", { name: /^Editar / })).toHaveCount(0);
});

test("lançamento manual parecido aparece como alerta na prévia", async ({ page }) => {
  const user = await createConfirmedUser();
  const accountId = await seedAccount(user, "Corrente");
  const rest = await restAsUser(user);
  const [category] = await rest.select<{ id: string }>(
    "categories",
    "select=id&kind=eq.expense&name=eq.Moradia",
  );
  await rest.insert("transactions", [
    {
      account_id: accountId,
      type: "expense",
      amount_cents: 125000,
      description: "Aluguel de dezembro",
      occurred_on: "2026-12-07",
      status: "paid",
      paid_on: "2026-12-07",
      category_id: category?.id,
    },
  ]);
  await signIn(page, user);

  await readFile(page, OFX);
  await expect(previewList(page).getByText(/Parecida com "Aluguel de dezembro"/)).toBeVisible();
  // O alerta "possível" não desmarca a linha: o usuário decide.
  await expect(page.getByRole("checkbox", { name: /ALUGUEL/ })).toBeChecked();
});

test("sem conta, a importação orienta a cadastrar uma", async ({ page }) => {
  await signIn(page, await createConfirmedUser());
  await page.goto("/importar");
  await expect(page.getByRole("link", { name: "Cadastrar conta" })).toBeVisible();
});

test("não é possível importar para a conta de outra pessoa, nem manipulando o formulário", async ({
  page,
}) => {
  const owner = await createConfirmedUser();
  const otherAccount = await seedAccount(owner, "Conta da outra pessoa");
  const user = await createConfirmedUser();
  await seedAccount(user, "Minha conta");
  await signIn(page, user);

  await page.goto("/importar");
  await page.getByLabel("Extrato de").evaluate((select: HTMLSelectElement, id: string) => {
    const option = select.options[0];
    if (option) option.value = `account:${id}`;
  }, otherAccount);
  await page.getByLabel("Arquivo OFX ou CSV").setInputFiles(OFX);
  await page.getByRole("button", { name: "Ler arquivo" }).click();
  await expect(page.getByText("Conta não encontrada.")).toBeVisible();
});

test.describe("celular", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("colunas e prévia cabem na tela, sem rolagem horizontal", async ({ page }) => {
    const user = await createConfirmedUser();
    await seedAccount(user, "Corrente");
    await signIn(page, user);
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    await readFile(page, CSV);
    await expect(page.getByRole("region", { name: "Colunas do CSV" })).toBeVisible();
    expect(await overflow()).toBe(0);
    await page.getByRole("button", { name: "Ver prévia" }).click();
    await expect(previewList(page)).toBeVisible();
    expect(await overflow()).toBe(0);
  });
});
