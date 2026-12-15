import { describe, expect, it } from "vitest";
import { centsToInput, parseAmountToCents } from "@/lib/money";

describe("parseAmountToCents", () => {
  it.each([
    ["1.250,00", 125000],
    ["1250,5", 125050],
    ["1250", 125000],
    ["R$ 12,30", 1230],
    ["R$ 12,30", 1230],
    ["0,99", 99],
    ["12.30", 1230],
    ["1.250", 125000],
    ["1.234.567,89", 123456789],
    [" 45 ", 4500],
  ])("%s → %i centavos", (input, cents) => {
    expect(parseAmountToCents(input)).toBe(cents);
  });

  it.each(["", "abc", "-10", "1,234,56", "12,345", "1.25.0", "1e3", "10,", "R$"])(
    "recusa %j",
    (input) => {
      expect(parseAmountToCents(input)).toBeNull();
    },
  );

  it("não perde centavos em valores grandes", () => {
    expect(parseAmountToCents("999.999.999,99")).toBe(99_999_999_999);
  });
});

describe("centsToInput", () => {
  it("formata para edição", () => {
    expect(centsToInput(125050)).toBe("1250,50");
    expect(centsToInput(5)).toBe("0,05");
  });
  it("ida e volta preserva o valor", () => {
    for (const cents of [1, 99, 100, 123456, 99_999_999_999]) {
      expect(parseAmountToCents(centsToInput(cents))).toBe(cents);
    }
  });
});
