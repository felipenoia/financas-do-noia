import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/auth";
import { seedFinances } from "./support/finances";
import { createConfirmedUser } from "./support/local-supabase";

// Fase 12: cabeçalhos de segurança e CSP com nonce. As páginas precisam
// funcionar sem nenhuma violação da política (nenhum script ou estilo barrado).

const PRIVATE_PAGES = [
  "/painel",
  "/movimentacoes",
  "/contas",
  "/cartoes",
  "/importar",
  "/relatorios",
  "/metas",
  "/configuracoes",
  "/configuracoes/categorias",
];
const PUBLIC_PAGES = ["/entrar", "/cadastro", "/recuperar-senha"];

/** Registra toda violação de CSP que o navegador relatar na página. */
async function watchViolations(page: Page) {
  const violations: string[] = [];
  await page.exposeFunction("__reportCsp", (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const report = (window as unknown as { __reportCsp: (text: string) => void }).__reportCsp;
      report(
        `${location.pathname} ${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}:${event.lineNumber}`,
      );
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text()))
      violations.push(message.text());
  });
  return violations;
}

test("as respostas trazem a CSP com nonce novo e os cabeçalhos de segurança", async ({
  request,
}) => {
  const first = await request.get("/entrar");
  const second = await request.get("/entrar");
  const csp = first.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).toContain("form-action 'self'");
  expect(csp).not.toContain("'unsafe-eval'");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(nonce).toBeTruthy();
  expect(second.headers()["content-security-policy"]).not.toContain(`'nonce-${nonce}'`);

  const headers = first.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["x-powered-by"]).toBeUndefined();

  // Todo script em linha da página leva o nonce desta resposta (ou é o script
  // fixo do React, liberado por hash).
  const html = await first.text();
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)];
  expect(inline.length).toBeGreaterThan(0);
  for (const [, attributes, body] of inline) {
    const allowed =
      (attributes ?? "").includes(`nonce="${nonce}"`) ||
      body === "requestAnimationFrame(function(){$RT=performance.now()});";
    expect(allowed, `script em linha sem nonce: ${(body ?? "").slice(0, 80)}`).toBe(true);
  }
});

test("páginas públicas abrem sem violar a CSP", async ({ page }) => {
  const violations = await watchViolations(page);
  for (const path of PUBLIC_PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(violations).toEqual([]);
});

test("páginas do app, com gráficos e formulários, funcionam sem violar a CSP", async ({ page }) => {
  test.setTimeout(90_000);
  const user = await createConfirmedUser();
  await seedFinances(user);
  const violations = await watchViolations(page);
  await signIn(page, user);
  for (const path of PRIVATE_PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  // O JavaScript do app está ativo: o painel desenha os gráficos (Recharts).
  await page.goto("/painel");
  await expect(page.locator(".recharts-surface").first()).toBeVisible();
  // Componentes interativos funcionam: o lançamento rápido abre, grava e fecha.
  await page.getByRole("button", { name: "Novo lançamento" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Novo lançamento" });
  await sheet.getByLabel("Valor").fill("12,34");
  await sheet.getByRole("button", { name: "Registrar despesa" }).click();
  await expect(sheet.getByRole("status")).toHaveText("Despesa registrada.");
  await page.goto("/relatorios?aba=evolucao");
  await page.waitForLoadState("networkidle");
  expect(violations).toEqual([]);
});

test("outro site não consegue exibir o app num iframe", async ({ page }) => {
  await page.setContent(
    `<iframe id="alvo" src="${test.info().project.use.baseURL ?? ""}/entrar"></iframe>`,
  );
  const frame = page.frameLocator("#alvo");
  await expect(frame.getByLabel("E-mail")).toHaveCount(0);
});
