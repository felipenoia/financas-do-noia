import { expect, test } from "@playwright/test";

test("a entrada leva ao painel, em português", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page).toHaveTitle("Painel · Finanças do Noia");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { level: 1, name: "Painel" })).toBeVisible();
});

test("rota inexistente mostra página 404 em português", async ({ page }) => {
  const response = await page.goto("/nao-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
});
