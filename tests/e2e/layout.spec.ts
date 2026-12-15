import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { createConfirmedUser } from "./support/local-supabase";

// Critério da Fase 3: layout revisado em 375 px, 768 px e 1440 px.
const viewports = [
  { name: "celular", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "computador", width: 1440, height: 900 },
] as const;

const routes = [
  { path: "/painel", title: "Painel" },
  { path: "/movimentacoes", title: "Movimentações" },
  { path: "/contas", title: "Contas" },
  { path: "/cartoes", title: "Cartões" },
  { path: "/relatorios", title: "Relatórios" },
  { path: "/metas", title: "Metas" },
  { path: "/importar", title: "Importar extrato" },
  { path: "/configuracoes", title: "Configurações" },
] as const;

const screenshotDir = process.env.SCREENSHOT_DIR;

// Toda a área é logada desde a Fase 4.
test.beforeEach(async ({ page }) => {
  await signIn(page, await createConfirmedUser());
});

/** Espera as transições de abertura terminarem antes de capturar a tela. */
async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished)),
  );
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const vp of viewports) {
  test.describe(`${vp.name} (${vp.width} px)`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("todas as rotas abrem sem rolagem horizontal", async ({ page }) => {
      for (const route of routes) {
        await page.goto(route.path);
        await expect(page.getByRole("heading", { level: 1, name: route.title })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    });

    test("tema escuro com a paleta aplicada", async ({ page }) => {
      await page.goto("/painel");
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bg).toBe("rgb(16, 19, 17)"); // #101311
    });

    if (screenshotDir) {
      test("captura de tela", async ({ page }) => {
        for (const route of ["/painel", "/movimentacoes"]) {
          await page.goto(route);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          const name = route.slice(1);
          await page.screenshot({
            path: `${screenshotDir}/${name}-${vp.width}.png`,
            fullPage: true,
          });
        }
      });
    }
  });
}

test.describe("celular: navegação inferior", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("mostra os destinos da decisão P8 e esconde a barra lateral", async ({ page }) => {
    await page.goto("/painel");
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav).toHaveCount(1);
    await expect(nav.getByRole("link", { name: "Painel" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Movimentações" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Cartões" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Novo lançamento" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Mais" })).toBeVisible();
  });

  test('o menu "Mais" navega e fecha', async ({ page }) => {
    await page.goto("/painel");
    await page.getByRole("button", { name: "Mais" }).click();
    const sheet = page.getByRole("dialog", { name: "Mais opções" });
    await expect(sheet).toBeVisible();
    for (const label of ["Contas", "Relatórios", "Metas", "Importar extrato", "Configurações"]) {
      await expect(sheet.getByRole("link", { name: label })).toBeVisible();
    }
    if (screenshotDir) {
      await settle(page);
      await page.screenshot({ path: `${screenshotDir}/menu-mais-375.png` });
    }
    await sheet.getByRole("link", { name: "Metas" }).click();
    await expect(page).toHaveURL(/\/metas$/);
    await expect(sheet).toBeHidden();
  });

  test('o botão "+" abre o lançamento rápido', async ({ page }) => {
    await page.goto("/movimentacoes");
    await page.getByRole("button", { name: "Novo lançamento" }).click();
    const sheet = page.getByRole("dialog", { name: "Novo lançamento" });
    await expect(sheet).toBeVisible();
    if (screenshotDir) {
      await settle(page);
      await page.screenshot({ path: `${screenshotDir}/lancamento-375.png` });
    }
    await sheet.getByRole("button", { name: "Fechar" }).click();
    await expect(sheet).toBeHidden();
  });
});

test.describe("computador: barra lateral", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("navega pela barra lateral e marca o destino ativo", async ({ page }) => {
    await page.goto("/painel");
    await expect(page.getByRole("button", { name: "Mais" })).toBeHidden();
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await nav.getByRole("link", { name: "Relatórios" }).click();
    await expect(page).toHaveURL(/\/relatorios$/);
    await expect(nav.getByRole("link", { name: "Relatórios" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page
      .getByRole("navigation", { name: "Configurações" })
      .getByRole("link", { name: "Configurações" })
      .click();
    await expect(page).toHaveURL(/\/configuracoes$/);
  });

  test('o botão "Novo lançamento" abre a folha lateral', async ({ page }) => {
    await page.goto("/painel");
    await page.getByRole("button", { name: "Novo lançamento" }).click();
    await expect(page.getByRole("dialog", { name: "Novo lançamento" })).toBeVisible();
    if (screenshotDir) {
      await settle(page);
      await page.screenshot({ path: `${screenshotDir}/lancamento-1440.png` });
    }
  });
});
