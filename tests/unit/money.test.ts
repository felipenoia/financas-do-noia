import { describe, expect, it } from "vitest";
import { formatCents } from "@/lib/money";

// Intl usa espaço não separável entre "R$" e o número; normalizamos para comparar.
const fmt = (cents: number | bigint) => formatCents(cents).replace(/ /g, " ");

describe("formatCents", () => {
  it("formata no padrão brasileiro", () => {
    expect(fmt(125000)).toBe("R$ 1.250,00");
    expect(fmt(0)).toBe("R$ 0,00");
    expect(fmt(5)).toBe("R$ 0,05");
    expect(fmt(99)).toBe("R$ 0,99");
    expect(fmt(123456789)).toBe("R$ 1.234.567,89");
  });

  it("formata valores negativos", () => {
    expect(fmt(-125050)).toBe("-R$ 1.250,50");
  });

  it("é exato em valores grandes, sem erro de ponto flutuante", () => {
    expect(fmt(900719925474099n)).toBe("R$ 9.007.199.254.740,99");
    expect(fmt(Number.MAX_SAFE_INTEGER)).toBe("R$ 90.071.992.547.409,91");
  });

  it("recusa valores que não são centavos inteiros", () => {
    expect(() => formatCents(10.5)).toThrow(RangeError);
    expect(() => formatCents(Number.NaN)).toThrow(RangeError);
  });
});
