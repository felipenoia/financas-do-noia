import { expect, type BrowserContext, type Page } from "@playwright/test";
import type { TestUser } from "./local-supabase";

export async function signIn(page: Page, user: TestUser) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(user.email);
  await page.getByLabel("Senha").fill(user.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

export async function sessionCookies(context: BrowserContext) {
  return (await context.cookies()).filter((cookie) =>
    /^sb-.+-auth-token(\.\d+)?$/.test(cookie.name),
  );
}

/** Tempo para o token de acesso entrar na margem de renovação (validade local 120 s, margem 90 s). */
export const WAIT_FOR_REFRESH_MS = 35_000;
