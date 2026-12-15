import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { seedAccount } from "./support/finances";
import { createConfirmedUser, restAsUser, type TestUser } from "./support/local-supabase";

// Importação de fatura de cartão (Fase 10) com arquivos de TESTE de dados fictícios.

const OFX = join(__dirname, "../fixtures/import/fatura-cartao-teste.ofx");
const CSV = join(__dirname, "../fixtures/import/fatura-cartao-teste.csv");

function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

async function seedCard(user: TestUser, name = "Cartão de teste") {
  const accountId = await seedAccount(user, "Corrente", 0);
  const rest = await restAsUser(user);
  const [card] = await rest.insert("cards", [
    { name, limit_cents: 500000, closing_day: 10, due_day: 20, payment_account_id: accountId },
  ]);
  if (!card) throw new Error("Cartão de teste não criado");
  return card.id;
}

async function readCardFile(page: Page, cardId: string, path: string) {
  await page.goto(`/importar?destino=card:${cardId}`);
  await page.getByLabel("Arquivo OFX ou CSV").setInputFiles(path);
  await page.getByRole("button", { name: "Ler arquivo" }).click();
}

function previewList(page: Page) {
  return page.getByRole("list", { name: "Linhas do extrato" });
}

test("fatura OFX: prévia, pagamento de fora, parcela nova e estorno; sem duplicar", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  const cardId = await seedCard(user);
  await signIn(page, user);

  await readCardFile(page, cardId, OFX);
  await expect(previewList(page).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByLabel("Fatura deste extrato")).toHaveValue("2026-11");
  await expect(page.getByRole("checkbox", { name: /PAGAMENTO RECEBIDO/ })).toBeDisabled();
  await expect(page.getByText("1 linha é pagamento da fatura e não será importada.")).toBeVisible();
  await expect(
    previewList(page).getByText(/Parcela 3 de 10: cria a compra com as parcelas 3 a 10/),
  ).toBeVisible();
  await expect(page.getByLabel("Descrição da linha 2")).toHaveValue("LOJA DEMO");

  await page.getByRole("button", { name: 'Usar "Outros" nas sem categoria' }).click();
  await page.getByLabel("Categoria da linha 1").selectOption({ label: "Alimentação" });
  await page.getByRole("button", { name: "Importar 3 linhas" }).click();
  await expect(page.getByRole("status").first()).toHaveText("3 lançamentos importados.");

  await page.goto(`/cartoes/${cardId}?fatura=2026-11`);
  const lines = page.getByRole("list", { name: "Lançamentos da fatura" });
  await expect(lines.getByRole("button", { name: /MERCADO TESTE/ })).toContainText(
    brl("R$ 120,00"),
  );
  await expect(lines.getByRole("button", { name: /LOJA DEMO 3\/10/ })).toContainText(
    brl("R$ 50,00"),
  );
  await expect(lines.getByRole("button", { name: /ESTORNO LOJA DEMO/ })).toContainText(
    brl("-R$ 20,00"),
  );
  await page.goto(`/cartoes/${cardId}?fatura=2026-12`);
  await expect(
    page.getByRole("list", { name: "Lançamentos da fatura" }).getByRole("button", {
      name: /LOJA DEMO 4\/10/,
    }),
  ).toBeVisible();

  // O mesmo arquivo de novo: tudo desmarcado e nada gravado.
  await readCardFile(page, cardId, OFX);
  await expect(page.getByText("Este mesmo arquivo já foi importado neste cartão")).toBeVisible();
  await expect(previewList(page).getByText("Já importada neste cartão.")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Importar 0 linhas" })).toBeVisible();
  await page.getByRole("checkbox", { name: /MERCADO TESTE/ }).check();
  await page.getByRole("button", { name: "Importar 1 linha" }).click();
  await expect(
    page.getByRole("region", { name: "Prévia da importação" }).getByRole("alert"),
  ).toContainText("já estão no cartão");
});

test("fatura CSV seguinte: parcela conhecida só é ligada; desfazer devolve a fatura", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  const cardId = await seedCard(user);
  await signIn(page, user);

  await readCardFile(page, cardId, OFX);
  await page.getByRole("button", { name: 'Usar "Outros" nas sem categoria' }).click();
  await page.getByRole("button", { name: "Importar 3 linhas" }).click();
  await expect(page.getByRole("status").first()).toHaveText("3 lançamentos importados.");

  await page.getByRole("button", { name: "Importar outro arquivo" }).click();
  await page.getByLabel("Arquivo OFX ou CSV").setInputFiles(CSV);
  await page.getByRole("button", { name: "Ler arquivo" }).click();
  await page
    .getByRole("region", { name: "Colunas do CSV" })
    .getByRole("button", {
      name: "Ver prévia",
    })
    .click();
  await expect(page.getByLabel("Fatura deste extrato")).toHaveValue("2026-12");
  await expect(
    previewList(page).getByText(/Parcela 4 de 10 de "LOJA DEMO", que já está no cartão/),
  ).toBeVisible();
  await page.getByLabel("Categoria da linha 4").selectOption({ label: "Saúde" });
  await page.getByRole("button", { name: "Importar 2 linhas" }).click();
  await expect(page.getByRole("status").first()).toHaveText(
    "1 lançamento importado, 1 parcela ligada à compra que já existia.",
  );

  await page.goto(`/cartoes/${cardId}?fatura=2026-12`);
  const december = page.getByRole("list", { name: "Lançamentos da fatura" });
  await expect(december.getByRole("button", { name: /LOJA DEMO 4\/10/ })).toHaveCount(1);
  await expect(december.getByRole("button", { name: /FARMACIA TESTE/ })).toBeVisible();

  // Desfazer a fatura de dezembro: a farmácia sai, a parcela 4 continua.
  await page.goto("/importar");
  const history = page.getByRole("list", { name: "Importações" });
  await expect(history.getByRole("listitem")).toHaveCount(2);
  await history
    .getByRole("listitem")
    .filter({ hasText: "fatura-cartao-teste.csv" })
    .getByRole("button", { name: "Desfazer" })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Importação desfeita: 1 removidas.").first()).toBeVisible();

  await page.goto(`/cartoes/${cardId}?fatura=2026-12`);
  const after = page.getByRole("list", { name: "Lançamentos da fatura" });
  await expect(after.getByRole("button", { name: /FARMACIA TESTE/ })).toHaveCount(0);
  await expect(after.getByRole("button", { name: /LOJA DEMO 4\/10/ })).toBeVisible();
});

test("não é possível importar no cartão de outra pessoa, nem manipulando o formulário", async ({
  page,
}) => {
  const owner = await createConfirmedUser();
  const otherCard = await seedCard(owner, "Cartão da outra pessoa");
  const user = await createConfirmedUser();
  await seedCard(user, "Meu cartão");
  await signIn(page, user);

  await page.goto("/importar");
  await page.getByLabel("Extrato de").evaluate((select: HTMLSelectElement, id: string) => {
    const option = select.options[0];
    if (option) option.value = `card:${id}`;
  }, otherCard);
  await page.getByLabel("Arquivo OFX ou CSV").setInputFiles(OFX);
  await page.getByRole("button", { name: "Ler arquivo" }).click();
  await expect(page.getByText("Cartão não encontrado.")).toBeVisible();
});

test.describe("celular", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("prévia da fatura cabe na tela", async ({ page }) => {
    const user = await createConfirmedUser();
    const cardId = await seedCard(user);
    await signIn(page, user);
    await readCardFile(page, cardId, OFX);
    await expect(previewList(page)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
