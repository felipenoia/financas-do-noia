import { describe, expect, it } from "vitest";
import {
  addMonths,
  capitalizeFirst,
  currentMonthKey,
  formatDate,
  formatMonthLong,
  formatMonthShort,
  maskBrDate,
  monthRange,
  monthsEndingAt,
  parseMonthKey,
  todayIso,
  toIsoDate,
} from "@/lib/dates";

describe("datas no fuso de São Paulo", () => {
  it("usa o dia de São Paulo, não o de UTC", () => {
    // 02:30 UTC de 1º de janeiro ainda é 31 de dezembro em São Paulo (UTC−3).
    const now = new Date("2027-01-01T02:30:00Z");
    expect(todayIso(now)).toBe("2026-12-31");
    expect(currentMonthKey(now)).toBe("2026-12");
  });
});

describe("parseMonthKey", () => {
  it("aceita AAAA-MM válido", () => {
    expect(parseMonthKey("2026-12")).toBe("2026-12");
    expect(parseMonthKey("2026-01")).toBe("2026-01");
  });
  it("recusa formatos e valores inválidos", () => {
    for (const value of [
      "2026-13",
      "2026-00",
      "2026-1",
      "26-12",
      "abc",
      "",
      "1800-01",
      undefined,
      ["2026-12"],
    ]) {
      expect(parseMonthKey(value)).toBeNull();
    }
  });
});

describe("aritmética de meses", () => {
  it("atravessa a virada do ano nos dois sentidos", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-06", -18)).toBe("2024-12");
  });
  it("monta o intervalo do mês com fim exclusivo", () => {
    expect(monthRange("2026-02")).toEqual({ start: "2026-02-01", endExclusive: "2026-03-01" });
    expect(monthRange("2026-12")).toEqual({ start: "2026-12-01", endExclusive: "2027-01-01" });
  });
  it("lista meses terminando no mês pedido", () => {
    expect(monthsEndingAt("2027-02", 4)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("formatação", () => {
  it("usa DD/MM/AAAA", () => {
    expect(formatDate("2026-12-05")).toBe("05/12/2026");
    expect(() => formatDate("05/12/2026")).toThrow();
  });
  it("escreve o mês em português", () => {
    expect(formatMonthLong("2026-03")).toBe("março de 2026");
    expect(formatMonthShort("2026-03")).toBe("mar");
    expect(capitalizeFirst(formatMonthLong("2026-12"))).toBe("Dezembro de 2026");
  });
});

describe("datas digitadas em DD/MM/AAAA", () => {
  it("converte para AAAA-MM-DD", () => {
    expect(toIsoDate("14/12/2026")).toBe("2026-12-14");
    expect(toIsoDate(" 01/02/2027 ")).toBe("2027-02-01");
    expect(toIsoDate("2026-12-14")).toBe("2026-12-14");
  });
  it("recusa datas inexistentes ou incompletas", () => {
    for (const value of ["30/02/2026", "14/13/2026", "1/12/2026", "14/12/26", "", "abc"]) {
      expect(toIsoDate(value)).toBeNull();
    }
  });
  it("a máscara insere as barras e descarta o resto", () => {
    expect(maskBrDate("1")).toBe("1");
    expect(maskBrDate("141")).toBe("14/1");
    expect(maskBrDate("14122026")).toBe("14/12/2026");
    expect(maskBrDate("14/12/2026999")).toBe("14/12/2026");
    expect(maskBrDate("ab14-12")).toBe("14/12");
  });
});
