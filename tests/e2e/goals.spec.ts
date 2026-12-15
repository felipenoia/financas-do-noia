import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { createConfirmedUser, restAsUser, type TestUser } from "./support/local-supabase";

// Metas financeiras (Fase 11), com dados de TESTE criados por usuários de teste.

function brl(text: string): RegExp {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`).replace(" ", "\\s");
  return new RegExp(escaped);
}

async function seedGoal(
  user: TestUser,
  name: string,
  targetCents: number,
  deposits: number[] = [],
) {
  const rest = await restAsUser(user);
  const [goal] = await rest.insert("financial_goals", [{ name, target_cents: targetCents }]);
  if (!goal) throw new Error("Meta de teste não criada");
  for (const amount of deposits) {
    await rest.insert("goal_contributions", [
      { goal_id: goal.id, kind: "deposit", amount_cents: amount, occurred_on: "2026-12-01" },
    ]);
  }
  return goal.id;
}

function summary(page: Page) {
  return page.getByRole("region", { name: "Resumo da meta" });
}

async function openSheet(page: Page, button: string, title: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  return sheet;
}

test("cria meta, registra aporte e retirada e acompanha o progresso", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user);

  await page.goto("/metas");
  await expect(page.getByText("Crie sua primeira meta")).toBeVisible();
  await page.getByLabel("Nome da meta").fill("Reserva de emergência");
  await page.getByLabel("Valor").fill("3.000,00");
  await page.getByLabel("Data limite (opcional)").fill("31/12/2030");
  await page.getByRole("button", { name: "Criar meta" }).click();
  await page.getByRole("link", { name: "Reserva de emergência" }).click();
  await expect(page.getByRole("heading", { name: "Reserva de emergência" })).toBeVisible();
  await expect(summary(page).getByTestId("percentual-meta")).toHaveText("0%");

  const deposit = await openSheet(page, "Novo aporte", "Novo aporte");
  await deposit.getByLabel("Valor").fill("1.250,00");
  await deposit.getByRole("button", { name: "Registrar aporte" }).click();
  await expect(deposit).toBeHidden();
  await expect(page.getByRole("status").first()).toHaveText("Aporte de R$ 1.250,00 registrado.");
  await expect(summary(page).getByTestId("percentual-meta")).toHaveText("41,7%");
  await expect(summary(page).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "42");

  // Retirada acima do saldo é recusada pelo banco (R1).
  const withdrawal = await openSheet(page, "Retirada", "Retirada");
  await withdrawal.getByLabel("Valor").fill("1.300,00");
  await withdrawal.getByRole("button", { name: "Registrar retirada" }).click();
  await expect(withdrawal.getByRole("alert")).toContainText("maior que o saldo da meta");
  await withdrawal.getByLabel("Valor").fill("250,00");
  await withdrawal.getByRole("button", { name: "Registrar retirada" }).click();
  await expect(withdrawal).toBeHidden();
  await expect(summary(page).getByTestId("percentual-meta")).toHaveText("33,3%");

  const history = page.getByRole("list", { name: "Histórico da meta" });
  await expect(history.getByRole("button")).toHaveCount(2);
  await page.goto("/metas");
  await expect(page.getByRole("link", { name: "Reserva de emergência" })).toContainText(
    brl("R$ 1.000,00"),
  );
});

test("meta atingida é concluída; arquivada não recebe aportes e pode ser reativada", async ({
  page,
}) => {
  const user = await createConfirmedUser();
  const goalId = await seedGoal(user, "Viagem", 100000, [60000, 50000]);
  await signIn(page, user);

  await page.goto(`/metas/${goalId}`);
  await expect(page.getByText("Meta atingida!")).toBeVisible();
  await expect(summary(page).getByTestId("percentual-meta")).toHaveText("110%");
  await page.getByRole("button", { name: "Concluir meta" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Concluir" }).click();
  await expect(page.getByText("Concluída").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo aporte" })).toHaveCount(0);
  await expect(page.getByText("Reative a meta para registrar")).toBeVisible();

  await page.goto("/metas");
  await expect(page.getByText("Concluídas (1)")).toBeVisible();

  await page.goto(`/metas/${goalId}`);
  await page.getByRole("button", { name: "Reativar" }).click();
  await expect(page.getByRole("button", { name: "Novo aporte" })).toBeVisible();
});

test("excluir: meta com aportes é recusada; sem aportes é excluída", async ({ page }) => {
  const user = await createConfirmedUser();
  const withHistory = await seedGoal(user, "Carro", 5000000, [10000]);
  const empty = await seedGoal(user, "Criada por engano", 1000);
  await signIn(page, user);

  await page.goto(`/metas/${withHistory}`);
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(
    page.getByRole("region", { name: "Resumo da meta" }).getByRole("alert"),
  ).toContainText("tem aportes e não pode ser excluída");

  await page.goto(`/metas/${empty}`);
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await page.waitForURL("**/metas");
  await expect(page.getByRole("link", { name: "Criada por engano" })).toHaveCount(0);
});

test("valor inválido é recusado no servidor com mensagem no campo", async ({ page }) => {
  const user = await createConfirmedUser();
  await signIn(page, user);
  await page.goto("/metas");
  await page.getByLabel("Nome da meta").fill("Sem valor");
  await page.getByLabel("Valor").fill("0");
  await page.getByLabel("Data limite (opcional)").fill("31/02/2030");
  await page.getByRole("button", { name: "Criar meta" }).click();
  await expect(page.getByText("O valor precisa ser maior que zero.")).toBeVisible();
  await expect(page.getByText("Informe uma data válida, como 31/12/2026.")).toBeVisible();
});

test("meta de outra pessoa não abre", async ({ page }) => {
  const owner = await createConfirmedUser();
  const goalId = await seedGoal(owner, "Meta da outra pessoa", 1000, [500]);
  const intruder = await createConfirmedUser();
  await signIn(page, intruder);
  await page.goto(`/metas/${goalId}`);
  await expect(page.getByText("Página não encontrada")).toBeVisible();
  await page.goto("/metas");
  await expect(page.getByText("Meta da outra pessoa")).toHaveCount(0);
});

test("metas no celular cabem na tela", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const user = await createConfirmedUser();
  const goalId = await seedGoal(
    user,
    "Uma meta com nome bem comprido para testar o corte",
    9999999,
    [123456],
  );
  await signIn(page, user);
  for (const path of ["/metas", `/metas/${goalId}`]) {
    await page.goto(path);
    await expect(page.getByRole("progressbar").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
});
