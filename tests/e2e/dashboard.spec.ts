import { expect, test, type Page } from "@playwright/test";
import { capitalizeFirst, currentMonthKey, formatMonthLong } from "@/lib/dates";
import { signIn } from "./support/auth";
import { seedFinances } from "./support/finances";
import { createConfirmedUser } from "./support/local-supabase";

/** "R$ 1.234,00" tolerando o espaço não separável do Intl. */
function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

function card(page: Page, label: string) {
  return page.getByRole("region", { name: label });
}

test("conta nova mostra o painel vazio explicativo, sem dados inventados", async ({ page }) => {
  await signIn(page, await createConfirmedUser());
  await expect(page.getByRole("heading", { name: "Seu painel está pronto" })).toBeVisible();
  await expect(page.getByText(/R\$/)).toHaveCount(0);
});

test("mostra saldo, totais do mês com pendentes, comparação, categorias e contas", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  const { month, previous } = await seedFinances(user);
  await signIn(page, user);

  await expect(page.getByTestId("periodo-atual")).toHaveText(
    capitalizeFirst(formatMonthLong(month)),
  );

  // Saldo: 1.000 inicial + 4.000 − 1.000 (anterior, pagos) + 5.000 − 300 (atual, pagos).
  await expect(card(page, "Saldo atual")).toContainText(brl("R$ 8.700,00"));

  const income = card(page, "Receitas do mês");
  await expect(income).toContainText(brl("R$ 5.800,00"));
  await expect(income).toContainText(brl("R$ 800,00 ainda a receber"));
  await expect(income).toContainText("+45% em relação a");

  const expense = card(page, "Despesas do mês");
  await expect(expense).toContainText(brl("R$ 1.800,00"));
  await expect(expense).toContainText(brl("R$ 1.500,00 ainda a pagar"));
  await expect(expense).toContainText("+50% em relação a");

  const result = card(page, "Resultado do mês");
  await expect(result).toContainText(brl("R$ 4.000,00"));
  await expect(result).toContainText(brl("+R$ 1.200,00 em relação a"));

  const categories = page.getByRole("list", { name: "Despesas por categoria" });
  await expect(categories.getByRole("listitem").first()).toContainText("Moradia");
  await expect(categories).toContainText("Alimentação");

  const payables = card(page, "Contas a pagar");
  await expect(payables).toContainText(brl("R$ 1.700,00"));
  await expect(payables).toContainText("Aluguel");
  const [py, pm] = previous.split("-");
  await expect(payables).toContainText(`Atrasada desde 25/${pm}/${py}`);

  const receivables = card(page, "Contas a receber");
  await expect(receivables).toContainText("Freela de site");

  const recent = page.getByRole("list", { name: "Últimas movimentações" });
  await expect(recent.getByRole("listitem")).toHaveCount(4);
  await expect(recent).toContainText("Salário do mês");
  await expect(recent).not.toContainText("Salário anterior");

  await expect(page.getByRole("table", { name: "Receitas e despesas por mês" })).toBeAttached();
});

test("o seletor de período troca o mês e volta ao mês atual", async ({ page }) => {
  const user = await createConfirmedUser();
  const { month, previous } = await seedFinances(user);
  await signIn(page, user);

  await page.getByRole("link", { name: /^Mês anterior/ }).click();
  await expect(page).toHaveURL(new RegExp(`/painel\\?mes=${previous}$`));
  await expect(page.getByTestId("periodo-atual")).toHaveText(
    capitalizeFirst(formatMonthLong(previous)),
  );
  await expect(card(page, "Receitas do mês")).toContainText(brl("R$ 4.000,00"));
  await expect(card(page, "Despesas do mês")).toContainText(brl("R$ 1.200,00"));

  await page.getByRole("link", { name: "Mês atual" }).click();
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByTestId("periodo-atual")).toHaveText(
    capitalizeFirst(formatMonthLong(month)),
  );
});

test("mês inválido na URL volta ao mês atual", async ({ page }) => {
  await signIn(page, await createConfirmedUser());
  await page.goto("/painel?mes=2026-13");
  await expect(page.getByTestId("periodo-atual")).toHaveText(
    capitalizeFirst(formatMonthLong(currentMonthKey())),
  );
});

test("o painel de um usuário não mostra dados de outro", async ({ page }) => {
  await seedFinances(await createConfirmedUser());
  await signIn(page, await createConfirmedUser());
  await expect(page.getByRole("heading", { name: "Seu painel está pronto" })).toBeVisible();
  await expect(page.getByText("Salário do mês")).toHaveCount(0);
});

test("com dados, o painel não rola para o lado no celular", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedFinances(user);
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, user);
  await expect(page.getByRole("region", { name: "Contas a receber" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
