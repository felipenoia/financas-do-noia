import { describe, expect, it } from "vitest";
import { isGuestOnlyPath, isPrivatePath, safeNextPath } from "@/lib/auth/routes";

describe("safeNextPath (proteção contra redirecionamento para outro site)", () => {
  it("aceita caminhos internos", () => {
    expect(safeNextPath("/contas")).toBe("/contas");
    expect(safeNextPath("/contas?aba=2")).toBe("/contas?aba=2");
  });

  it.each([
    "//evil.example",
    "https://evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("recusa %s e volta ao painel", (value) => {
    expect(safeNextPath(value)).toBe("/painel");
  });
});

describe("rotas", () => {
  it("telas de login e cadastro são só para quem não entrou", () => {
    expect(isGuestOnlyPath("/entrar")).toBe(true);
    expect(isGuestOnlyPath("/cadastro")).toBe(true);
    expect(isGuestOnlyPath("/recuperar-senha")).toBe(true);
    expect(isGuestOnlyPath("/painel")).toBe(false);
  });

  it("a área logada e a redefinição de senha exigem sessão", () => {
    for (const path of ["/", "/painel", "/contas", "/configuracoes", "/redefinir-senha"]) {
      expect(isPrivatePath(path)).toBe(true);
    }
  });

  it("a rota de confirmação de e-mail é aberta", () => {
    expect(isPrivatePath("/auth/confirm")).toBe(false);
    expect(isPrivatePath("/auth/confirm/recuperacao")).toBe(false);
    expect(isPrivatePath("/entrar")).toBe(false);
  });
});
