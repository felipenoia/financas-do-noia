import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { seedAllTables, seedFinances } from "./support/finances";
import { createConfirmedUser } from "./support/local-supabase";

// Fase 12: acessibilidade automática (axe-core, regras WCAG 2.1 A e AA) em
// todas as telas, no computador e no celular. Dados de TESTE.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function audit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map(
    (violation) =>
      `${path}: ${violation.id} (${violation.impact}) — ${violation.help} — ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(" "))
        .join(" | ")}`,
  );
}

const PUBLIC_PAGES = ["/entrar", "/cadastro", "/recuperar-senha", "/conta-excluida"];

for (const viewport of [
  { name: "computador", width: 1440, height: 900 },
  { name: "celular", width: 375, height: 812 },
]) {
  test.describe(viewport.name, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("telas públicas sem problemas de acessibilidade", async ({ page }) => {
      const problems: string[] = [];
      for (const path of PUBLIC_PAGES) problems.push(...(await audit(page, path)));
      expect(problems).toEqual([]);
    });

    test("telas do app, com dados, sem problemas de acessibilidade", async ({ page }) => {
      test.setTimeout(120_000);
      const user = await createConfirmedUser();
      await seedFinances(user);
      const seeded = await seedAllTables(user);
      await signIn(page, user);
      const pages = [
        "/painel",
        "/movimentacoes",
        "/contas",
        `/contas/${seeded.ids.accounts}`,
        "/cartoes",
        `/cartoes/${seeded.ids.cards}`,
        "/importar",
        "/relatorios",
        "/relatorios?aba=categorias",
        "/relatorios?aba=evolucao",
        "/relatorios?aba=comparar",
        "/metas",
        `/metas/${seeded.ids.financial_goals}`,
        "/configuracoes",
        "/configuracoes/categorias",
      ];
      const problems: string[] = [];
      for (const path of pages) problems.push(...(await audit(page, path)));
      expect(problems).toEqual([]);
    });
  });
}
