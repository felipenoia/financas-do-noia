import { expect, test, type Page } from "@playwright/test";
import { todayIso } from "@/lib/dates";
import { signIn } from "./support/auth";
import { seedAccount } from "./support/finances";
import { createConfirmedUser, restAsUser, type TestUser } from "./support/local-supabase";

// Cartões de crédito (Fase 10), com dados de TESTE criados por usuários de teste.

function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

function daysAgo(days: number): string {
  const [year, month, day] = todayIso().split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) - days));
  return date.toISOString().slice(0, 10);
}

async function seedCard(user: TestUser, accountId: string, limitCents = 500000) {
  const rest = await restAsUser(user);
  const [card] = await rest.insert("cards", [
    {
      name: "Cartão de teste",
      limit_cents: limitCents,
      closing_day: 10,
      due_day: 20,
      payment_account_id: accountId,
    },
  ]);
  if (!card) throw new Error("Cartão de teste não criado");
  return card.id;
}

async function seedPurchase(
  user: TestUser,
  cardId: string,
  purchase: { description: string; date: string; totalCents: number; installments: number },
) {
  const rest = await restAsUser(user);
  const [category] = await rest.select<{ id: string }>(
    "categories",
    "select=id&name=eq.Alimenta%C3%A7%C3%A3o",
  );
  if (!category) throw new Error("Categoria inicial ausente");
  await rest.rpc<string>("create_card_purchase", {
    p_card_id: cardId,
    p_category_id: category.id,
    p_description: purchase.description,
    p_purchase_date: purchase.date,
    p_total_cents: purchase.totalCents,
    p_installment_count: purchase.installments,
  });
  const month = await rest.rpc<string>("card_reference_month_for", {
    p_card_id: cardId,
    p_date: purchase.date,
  });
  return month.slice(0, 7);
}

async function openSheet(page: Page, button: string, title: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  return sheet;
}

test("cadastra cartão e compra parcelada com centavos nas primeiras parcelas", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedAccount(user, "Corrente", 100000);
  await signIn(page, user);

  await page.goto("/cartoes");
  await page.getByLabel("Nome do cartão").fill("Roxinho");
  await page.getByLabel("Limite total (R$)").fill("2.000,00");
  await page.getByLabel("Conta que paga a fatura").selectOption({ label: "Corrente" });
  await page.getByLabel("Dia do fechamento").fill("10");
  await page.getByLabel("Dia do vencimento").fill("20");
  await page.getByRole("button", { name: "Cadastrar cartão" }).click();
  await page.getByRole("link", { name: /Roxinho/ }).click();
  await expect(page.getByRole("heading", { name: "Roxinho", level: 1 })).toBeVisible();
  await expect(page.getByTestId("situacao-fatura")).toHaveText("Aberta");

  const sheet = await openSheet(page, "Nova compra", "Nova compra");
  await sheet.getByLabel("Valor").fill("100,00");
  await sheet.getByLabel("Parcelas").selectOption("3");
  await sheet.getByLabel("Descrição").fill("Fone de ouvido");
  await sheet.getByLabel("Categoria").selectOption({ label: "Compras" });
  await sheet.getByRole("button", { name: "Registrar compra" }).click();
  await expect(sheet).toBeHidden();

  const lines = page.getByRole("list", { name: "Lançamentos da fatura" });
  await expect(lines.getByRole("button", { name: /Fone de ouvido 1\/3/ })).toContainText(
    brl("R$ 33,34"),
  );
  await expect(page.getByTestId("limite-usado")).toHaveText(brl("R$ 100,00"));
  await expect(page.getByTestId("limite-disponivel")).toHaveText(brl("R$ 1.900,00"));

  await page.getByRole("link", { name: /Próxima fatura/ }).click();
  await expect(
    page
      .getByRole("list", { name: "Lançamentos da fatura" })
      .getByRole("button", { name: /Fone de ouvido 2\/3/ }),
  ).toContainText(brl("R$ 33,33"));
});

test("fatura fechada: paga pela conta, sem contar a despesa duas vezes", async ({ page }) => {
  const user = await createConfirmedUser();
  const accountId = await seedAccount(user, "Corrente", 100000);
  const cardId = await seedCard(user, accountId);
  const month = await seedPurchase(user, cardId, {
    description: "Mercado antigo",
    date: daysAgo(70),
    totalCents: 30000,
    installments: 1,
  });
  await signIn(page, user);

  // Painel: a fatura vencida aparece uma vez em Contas a pagar, com link para ela.
  await page.goto("/painel");
  const payables = page.getByRole("region", { name: "Contas a pagar" });
  await expect(payables.getByRole("link", { name: "Fatura Cartão de teste" })).toHaveAttribute(
    "href",
    `/cartoes/${cardId}?fatura=${month}`,
  );
  await expect(payables).toContainText(brl("R$ 300,00"));
  await expect(payables).toContainText("Atrasada desde");

  await page.goto(`/cartoes/${cardId}?fatura=${month}`);
  await expect(page.getByTestId("situacao-fatura")).toHaveText("Vencida");

  // R6: compra com parcela em fatura fechada não muda de valor nem é excluída.
  await page.getByRole("button", { name: /Mercado antigo/ }).click();
  const edit = page.getByRole("dialog", { name: "Editar compra" });
  await expect(edit.getByText("Há parcelas em fatura fechada")).toBeVisible();
  await expect(edit.getByLabel("Valor")).toHaveCount(0);
  await expect(edit.getByRole("button", { name: "Excluir compra" })).toHaveCount(0);
  await edit.getByRole("button", { name: "Fechar" }).click();

  const pay = await openSheet(page, "Pagar fatura", "Pagar fatura");
  await expect(pay.getByLabel("Valor")).toHaveValue("300,00");
  await pay.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(pay).toBeHidden();
  await expect(page.getByTestId("situacao-fatura")).toHaveText("Paga");
  await expect(page.getByTestId("limite-usado")).toHaveText(brl("R$ 0,00"));

  // O pagamento sai da conta, mas não é despesa (R2).
  await page.goto("/contas");
  await expect(
    page.getByRole("list", { name: "Suas contas" }).getByRole("link", { name: /Corrente/ }),
  ).toContainText(brl("R$ 700,00"));
  await page.goto("/movimentacoes");
  await expect(page.getByRole("link", { name: "Ver fatura: Pagamento de fatura" })).toHaveAttribute(
    "href",
    `/cartoes/${cardId}?fatura=${month}`,
  );
  await expect(page.getByRole("region", { name: "Totais do filtro" })).not.toContainText(
    brl("R$ 300,00"),
  );
  await page.goto("/painel");
  await expect(page.getByRole("region", { name: "Contas a pagar" })).not.toContainText(
    "Fatura Cartão de teste",
  );
});

test("pagamento acima do valor em aberto é recusado", async ({ page }) => {
  const user = await createConfirmedUser();
  const accountId = await seedAccount(user, "Corrente", 100000);
  const cardId = await seedCard(user, accountId);
  const month = await seedPurchase(user, cardId, {
    description: "Farmácia",
    date: daysAgo(70),
    totalCents: 5000,
    installments: 1,
  });
  await signIn(page, user);

  await page.goto(`/cartoes/${cardId}?fatura=${month}`);
  const pay = await openSheet(page, "Pagar fatura", "Pagar fatura");
  await pay.getByLabel("Valor").fill("80,00");
  await pay.getByRole("button", { name: "Registrar pagamento" }).click();
  await expect(pay.getByRole("alert")).toContainText(/valor em aberto/i);
});

test("estorno reduz a fatura aberta e pode ser excluído", async ({ page }) => {
  const user = await createConfirmedUser();
  const accountId = await seedAccount(user, "Corrente", 0);
  const cardId = await seedCard(user, accountId);
  await seedPurchase(user, cardId, {
    description: "Tênis",
    date: todayIso(),
    totalCents: 40000,
    installments: 1,
  });
  await signIn(page, user);

  await page.goto(`/cartoes/${cardId}`);
  const sheet = await openSheet(page, "Estorno, tarifa ou juros", "Outro lançamento");
  await sheet.getByLabel("Tipo").selectOption({ label: "Estorno" });
  await sheet.getByLabel("Valor").fill("150,00");
  await sheet.getByLabel("Descrição").fill("Estorno tênis");
  await sheet.getByRole("button", { name: /Registrar/ }).click();
  await expect(sheet).toBeHidden();

  const lines = page.getByRole("list", { name: "Lançamentos da fatura" });
  await expect(lines.getByRole("button", { name: /Estorno tênis/ })).toContainText(
    brl("-R$ 150,00"),
  );
  await expect(page.getByTestId("limite-usado")).toHaveText(brl("R$ 250,00"));

  await lines.getByRole("button", { name: /Estorno tênis/ }).click();
  const edit = page.getByRole("dialog", { name: /Editar estorno/ });
  await edit.getByRole("button", { name: "Excluir lançamento" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir lançamento" }).click();
  await expect(lines.getByRole("button", { name: /Estorno tênis/ })).toHaveCount(0);
  await expect(page.getByTestId("limite-usado")).toHaveText(brl("R$ 400,00"));
});

test("cartão de outra pessoa não abre", async ({ page }) => {
  const owner = await createConfirmedUser();
  const accountId = await seedAccount(owner, "Corrente", 0);
  const cardId = await seedCard(owner, accountId);
  const intruder = await createConfirmedUser();
  await signIn(page, intruder);

  await page.goto(`/cartoes/${cardId}`);
  await expect(page.getByText("Página não encontrada")).toBeVisible();
  await page.goto("/cartoes");
  await expect(page.getByText("Cartão de teste")).toHaveCount(0);
});

test("fatura no celular cabe na tela", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const user = await createConfirmedUser();
  const accountId = await seedAccount(user, "Corrente", 0);
  const cardId = await seedCard(user, accountId);
  await seedPurchase(user, cardId, {
    description: "Uma compra com descrição bem comprida para testar o corte do texto",
    date: todayIso(),
    totalCents: 123456,
    installments: 12,
  });
  await signIn(page, user);

  await page.goto(`/cartoes/${cardId}`);
  await expect(page.getByRole("list", { name: "Lançamentos da fatura" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
