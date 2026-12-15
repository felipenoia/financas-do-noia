import { expect, test, type Page } from "@playwright/test";
import { capitalizeFirst, formatMonthLong } from "@/lib/dates";
import { signIn } from "./support/auth";
import { seedAccount, seedFinances } from "./support/finances";
import { createConfirmedUser, restAsUser, type TestUser } from "./support/local-supabase";

// Dados de seedFinances (mês atual e anterior):
//   anterior: receitas 4.000 (pagas); despesas 1.000 pagas + 200 pendentes
//   atual:    receitas 5.000 pagas + 800 pendentes; despesas 300 pagas + 1.500 pendentes
//   conta:    saldo inicial 1.000 no dia 1 do mês anterior

function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

function region(page: Page, name: string | RegExp) {
  return page.getByRole("region", { name });
}

async function accountIdOf(user: TestUser, name: string): Promise<string> {
  const rest = await restAsUser(user);
  const [account] = await rest.select<{ id: string }>(
    "accounts",
    `select=id&name=eq.${encodeURIComponent(name)}`,
  );
  if (!account) throw new Error(`Conta ausente: ${name}`);
  return account.id;
}

test("conta nova mostra o estado vazio explicativo, sem dados inventados", async ({ page }) => {
  await signIn(page, await createConfirmedUser());
  await page.goto("/relatorios");
  await expect(page.getByRole("heading", { name: "Seus relatórios aparecem aqui" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cadastrar conta" })).toBeVisible();
  await expect(page.getByText(/R\$/)).toHaveCount(0);
});

test("aba Mensal: totais iguais aos do painel para o mesmo mês", async ({ page }) => {
  const user = await createConfirmedUser();
  const { month } = await seedFinances(user);
  await signIn(page, user);

  const dashboard = {
    income: await region(page, "Receitas do mês").locator("p").first().innerText(),
    expense: await region(page, "Despesas do mês").locator("p").first().innerText(),
    result: await region(page, "Resultado do mês").locator("p").first().innerText(),
  };
  expect(dashboard.income).toMatch(brl("R$ 5.800,00"));

  await page.goto("/relatorios");
  const label = formatMonthLong(month);
  await expect(region(page, `Receitas em ${label}`)).toContainText(dashboard.income);
  await expect(region(page, `Despesas em ${label}`)).toContainText(dashboard.expense);
  await expect(region(page, `Resultado em ${label}`)).toContainText(dashboard.result);
  await expect(region(page, `Receitas em ${label}`)).toContainText(
    brl("R$ 800,00 ainda a receber"),
  );
  await expect(region(page, `Despesas em ${label}`)).toContainText(
    brl("R$ 1.500,00 ainda a pagar"),
  );

  const table = page.getByRole("table", { name: /Receitas, despesas e resultado por mês/ });
  const row = table.getByRole("row", {
    name: new RegExp(`^${capitalizeFirst(formatMonthLong(month).replace(/ de \d{4}$/, ""))}`),
  });
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect(row).toContainText(brl("R$ 5.800,00"));
  await expect(row).toContainText(brl("R$ 1.800,00"));
  await expect(row).toContainText(brl("R$ 4.000,00"));
});

test("aba Por categoria: despesas e receitas, e o filtro de categoria", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedFinances(user);
  await signIn(page, user);

  await page.goto("/relatorios");
  await page.getByRole("link", { name: "Por categoria" }).click();
  await expect(page).toHaveURL(/aba=categorias/);
  const expenses = page.getByRole("list", { name: "Despesas por categoria" });
  await expect(expenses.getByRole("listitem")).toHaveCount(2);
  await expect(expenses.getByRole("listitem").first()).toContainText("Moradia");
  await expect(expenses.getByRole("listitem").first()).toContainText(brl("R$ 1.500,00"));

  await page.getByRole("link", { name: "Receitas", exact: true }).click();
  await expect(page).toHaveURL(/tipo=receita/);
  const incomes = page.getByRole("list", { name: "Receitas por categoria" });
  await expect(incomes.getByRole("listitem").first()).toContainText("Salário");
  await expect(incomes).toContainText("Freelance");

  // Filtro de categoria: só Alimentação.
  await page.getByLabel("Categoria", { exact: true }).selectOption({ label: "Alimentação" });
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/categoria=/);
  await expect(page.getByText(/Nenhuma receita em .* com os filtros escolhidos/)).toBeVisible();
  await page.getByRole("link", { name: "Despesas", exact: true }).click();
  const filtered = page.getByRole("list", { name: "Despesas por categoria" });
  await expect(filtered.getByRole("listitem")).toHaveCount(1);
  await expect(filtered).toContainText(brl("R$ 300,00"));

  await page.getByRole("link", { name: "Limpar categoria e conta" }).click();
  await expect(
    page.getByRole("list", { name: "Despesas por categoria" }).getByRole("listitem"),
  ).toHaveCount(2);
});

test("filtro de conta separa os valores de cada conta", async ({ page }) => {
  const user = await createConfirmedUser();
  const { month } = await seedFinances(user);
  const otherId = await seedAccount(user, "Carteira", 5000);
  const rest = await restAsUser(user);
  const [category] = await rest.select<{ id: string }>("categories", "select=id&name=eq.Lazer");
  await rest.insert("transactions", [
    {
      account_id: otherId,
      type: "expense",
      amount_cents: 2500,
      description: "Cinema",
      occurred_on: `${month}-02`,
      status: "paid",
      paid_on: `${month}-02`,
      category_id: category?.id,
    },
  ]);
  await signIn(page, user);

  const label = formatMonthLong(month);
  await page.goto("/relatorios");
  await expect(region(page, `Despesas em ${label}`)).toContainText(brl("R$ 1.825,00"));

  await page.getByLabel("Conta", { exact: true }).selectOption({ label: "Carteira" });
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(new RegExp(`conta=${otherId}`));
  await expect(region(page, `Despesas em ${label}`)).toContainText(brl("R$ 25,00"));
  await expect(region(page, `Receitas em ${label}`)).toContainText(brl("R$ 0,00"));
});

test("aba Evolução: saldo no fim de cada mês, igual ao painel no mês atual", async ({ page }) => {
  const user = await createConfirmedUser();
  const { month, previous } = await seedFinances(user);
  await signIn(page, user);

  await page.goto("/relatorios?aba=evolucao");
  const table = page.getByRole("table", { name: "Saldo no fim de cada mês e variação" });
  await expect(table.getByRole("row")).toHaveCount(13);
  const current = table.getByRole("row", {
    name: new RegExp(`^${capitalizeFirst(formatMonthLong(month))}`),
  });
  // 1.000 + 4.000 − 1.000 + 5.000 − 300: o mesmo "Saldo atual" do painel.
  await expect(current).toContainText(brl("R$ 8.700,00"));
  await expect(current).toContainText(brl("R$ 4.700,00"));
  const before = table.getByRole("row", {
    name: new RegExp(`^${capitalizeFirst(formatMonthLong(previous))}`),
  });
  await expect(before).toContainText(brl("R$ 4.000,00"));
});

test("aba Comparar períodos: compara com o mês anterior e com outro mês", async ({ page }) => {
  const user = await createConfirmedUser();
  const { previous } = await seedFinances(user);
  await signIn(page, user);

  await page.goto("/relatorios?aba=comparar");
  const income = page.getByRole("region", { name: "Receitas", exact: true });
  await expect(income).toContainText(brl("R$ 5.800,00"));
  await expect(income).toContainText(brl("R$ 4.000,00"));
  await expect(income).toContainText(brl("+R$ 1.800,00"));
  await expect(income).toContainText("+45%");
  const expenses = page.getByRole("region", { name: "Despesas", exact: true });
  await expect(expenses).toContainText("+50%");

  const categories = page.getByRole("table", { name: /^Despesas por categoria:/ });
  await expect(categories.getByRole("row", { name: /Moradia/ })).toContainText(brl("+R$ 1.500,00"));
  await expect(categories.getByRole("row", { name: /Alimentação/ })).toContainText(
    brl("−R$ 700,00"),
  );

  // Comparar com dois meses antes: sem dados lá, tudo vira diferença.
  const [py, pm] = previous.split("-");
  const twoBefore =
    Number(pm) === 1 ? `${Number(py) - 1}-12` : `${py}-${String(Number(pm) - 1).padStart(2, "0")}`;
  await page.getByLabel(/^Comparar .* com$/).selectOption(twoBefore);
  await page.getByRole("button", { name: "Comparar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`comparar=${twoBefore}`));
  await expect(page.getByRole("region", { name: "Receitas", exact: true })).toContainText("(—)");
});

test("período sem movimentações mostra o estado vazio", async ({ page }) => {
  const user = await createConfirmedUser();
  await seedFinances(user);
  await signIn(page, user);
  await page.goto("/relatorios?ano=2001&mes=");
  await expect(page.getByRole("heading", { name: "Sem dados neste período" })).toBeVisible();
  await page.goto("/relatorios?aba=categorias&ano=2001&mes=05");
  await expect(page.getByRole("heading", { name: "Sem dados neste período" })).toBeVisible();
});

test("outra pessoa não vê os dados nem usando o id da conta alheia", async ({ page }) => {
  const owner = await createConfirmedUser();
  await seedFinances(owner);
  const ownerAccount = await accountIdOf(owner, "Conta de teste");

  const intruder = await createConfirmedUser();
  await seedAccount(intruder, "Minha conta");
  await signIn(page, intruder);

  await page.goto(`/relatorios?conta=${ownerAccount}`);
  await expect(page.getByRole("heading", { name: "Sem dados neste período" })).toBeVisible();
  await page.goto(`/relatorios?aba=evolucao&conta=${ownerAccount}`);
  const table = page.getByRole("table", { name: "Saldo no fim de cada mês e variação" });
  await expect(table).not.toContainText(brl("R$ 8.700,00"));
  await expect(table.getByRole("row").nth(12)).toContainText(brl("R$ 0,00"));
});

test.describe("celular", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("as quatro abas cabem na tela, sem rolagem horizontal da página", async ({ page }) => {
    const user = await createConfirmedUser();
    await seedFinances(user);
    await signIn(page, user);
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    for (const tab of ["mensal", "categorias", "evolucao", "comparar"]) {
      await page.goto(`/relatorios?aba=${tab}`);
      await expect(page.getByRole("link", { name: "Comparar períodos" })).toBeVisible();
      expect(await overflow(), `aba ${tab}`).toBe(0);
    }
  });
});
