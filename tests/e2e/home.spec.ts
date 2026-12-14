import { expect, test } from "@playwright/test";

test("página inicial carrega com nome e idioma corretos", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Finanças do Noia");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { name: "Finanças do Noia" })).toBeVisible();
});
