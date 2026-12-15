import { describe, expect, it } from "vitest";
import { newPasswordSchema, signUpSchema } from "@/features/auth/schemas";

describe("validação de cadastro", () => {
  it("normaliza o e-mail e remove espaços do nome", () => {
    const parsed = signUpSchema.parse({
      fullName: "  Ana  ",
      email: "  Ana@Exemplo.COM ",
      password: "12345678",
    });
    expect(parsed).toMatchObject({ fullName: "Ana", email: "ana@exemplo.com" });
  });

  it("exige senha de pelo menos 8 caracteres", () => {
    const result = signUpSchema.safeParse({
      fullName: "Ana",
      email: "a@b.co",
      password: "1234567",
    });
    expect(result.success).toBe(false);
  });

  it("recusa nome com mais de 100 caracteres", () => {
    const result = signUpSchema.safeParse({
      fullName: "x".repeat(101),
      email: "a@b.co",
      password: "12345678",
    });
    expect(result.success).toBe(false);
  });
});

describe("nova senha", () => {
  it("exige que as duas senhas sejam iguais", () => {
    const result = newPasswordSchema.safeParse({
      password: "12345678",
      confirmPassword: "87654321",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });
});
