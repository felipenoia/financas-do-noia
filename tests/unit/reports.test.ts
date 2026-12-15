import { describe, expect, it } from "vitest";
import {
  monthTotals,
  periodTotals,
  totalsByCategory,
  type SummaryRow,
} from "@/features/dashboard/summary";
import { compareByCategory } from "@/features/reports/compare";
import {
  availableYears,
  compareOptions,
  evolutionMonths,
  parseReportFilters,
  periodLabel,
  periodMonths,
  reportHref,
  yearMonths,
} from "@/features/reports/filters";

const CURRENT = "2026-12";
const ID = "7d3c5f0e-8a2b-4c1d-9e6f-0a1b2c3d4e5f";

const categories = [
  { id: "sal", name: "Salário", color: "#16A36A" },
  { id: "ali", name: "Alimentação", color: "#F18B8B" },
  { id: "mor", name: "Moradia", color: "#A7B4AB" },
];

const rows: SummaryRow[] = [
  { month: "2026-12", type: "income", status: "paid", categoryId: "sal", totalCents: 500000 },
  { month: "2026-12", type: "expense", status: "pending", categoryId: "mor", totalCents: 150000 },
  { month: "2026-12", type: "expense", status: "paid", categoryId: "ali", totalCents: 30000 },
  { month: "2026-11", type: "expense", status: "paid", categoryId: "ali", totalCents: 100000 },
  { month: "2026-11", type: "income", status: "pending", categoryId: "sal", totalCents: 20000 },
  { month: "2025-12", type: "expense", status: "paid", categoryId: "mor", totalCents: 140000 },
];

describe("parseReportFilters", () => {
  it("sem parâmetros: aba Mensal no mês atual, comparando com o mês anterior", () => {
    expect(parseReportFilters({}, CURRENT)).toEqual({
      tab: "mensal",
      period: { kind: "month", month: "2026-12" },
      categoryId: null,
      accountId: null,
      flow: "expense",
      compareTo: { kind: "month", month: "2026-11" },
    });
  });

  it("ano com mês vazio é o ano inteiro; comparação padrão é o ano anterior", () => {
    const filters = parseReportFilters({ ano: "2025", mes: "" }, CURRENT);
    expect(filters.period).toEqual({ kind: "year", year: 2025 });
    expect(filters.compareTo).toEqual({ kind: "year", year: 2024 });
  });

  it("aceita mês como MM (com ano) ou AAAA-MM", () => {
    expect(parseReportFilters({ ano: "2025", mes: "03" }, CURRENT).period).toEqual({
      kind: "month",
      month: "2025-03",
    });
    expect(parseReportFilters({ mes: "2024-07" }, CURRENT).period).toEqual({
      kind: "month",
      month: "2024-07",
    });
  });

  it("valores inválidos voltam ao padrão", () => {
    const filters = parseReportFilters(
      { aba: "admin", ano: "20x6", mes: "13", categoria: "1 or 1=1", conta: "x", tipo: "?" },
      CURRENT,
    );
    expect(filters.tab).toBe("mensal");
    expect(filters.period).toEqual({ kind: "month", month: CURRENT });
    expect(filters.categoryId).toBeNull();
    expect(filters.accountId).toBeNull();
    expect(filters.flow).toBe("expense");
  });

  it("lê categoria, conta, tipo e comparação válidos", () => {
    const filters = parseReportFilters(
      {
        aba: "comparar",
        ano: "2026",
        mes: "12",
        categoria: ID,
        conta: ID,
        tipo: "receita",
        comparar: "2025-12",
      },
      CURRENT,
    );
    expect(filters).toMatchObject({
      tab: "comparar",
      categoryId: ID,
      accountId: ID,
      flow: "income",
      compareTo: { kind: "month", month: "2025-12" },
    });
  });

  it("comparação com granularidade diferente ou com o próprio período vira o período anterior", () => {
    expect(parseReportFilters({ mes: "2026-12", comparar: "2025" }, CURRENT).compareTo).toEqual({
      kind: "month",
      month: "2026-11",
    });
    expect(
      parseReportFilters({ ano: "2026", mes: "", comparar: "2026" }, CURRENT).compareTo,
    ).toEqual({
      kind: "year",
      year: 2025,
    });
  });
});

describe("meses dos períodos", () => {
  it("um mês ou os 12 meses do ano", () => {
    expect(periodMonths({ kind: "month", month: "2026-05" })).toEqual(["2026-05"]);
    const year = periodMonths({ kind: "year", year: 2026 });
    expect(year).toHaveLength(12);
    expect(year[0]).toBe("2026-01");
    expect(year[11]).toBe("2026-12");
  });

  it("aba Mensal mostra sempre o ano do período", () => {
    expect(yearMonths({ kind: "month", month: "2025-05" })[0]).toBe("2025-01");
  });

  it("aba Evolução: 12 meses até o mês, ou o ano até o mês atual", () => {
    const fromMonth = evolutionMonths({ kind: "month", month: "2026-03" }, CURRENT);
    expect(fromMonth[0]).toBe("2025-04");
    expect(fromMonth[11]).toBe("2026-03");
    expect(evolutionMonths({ kind: "year", year: 2026 }, "2026-04")).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
    ]);
    expect(evolutionMonths({ kind: "year", year: 2025 }, CURRENT)).toHaveLength(12);
  });

  it("rótulos em português", () => {
    expect(periodLabel({ kind: "month", month: "2026-12" })).toBe("dezembro de 2026");
    expect(periodLabel({ kind: "year", year: 2026 })).toBe("2026");
  });
});

describe("opções de período", () => {
  it("anos do primeiro com dados até o atual, do mais novo ao mais antigo", () => {
    expect(availableYears(2024, 2026, 2026)).toEqual([2026, 2025, 2024]);
    expect(availableYears(null, null, 2026)).toEqual([2026]);
    expect(availableYears(2026, 2027, 2026)).toEqual([2027, 2026]);
  });

  it("comparação de mês oferece os 24 meses anteriores", () => {
    const options = compareOptions({ kind: "month", month: "2026-12" }, []);
    expect(options).toHaveLength(24);
    expect(options[0]).toEqual({ kind: "month", month: "2026-11" });
    expect(options[11]).toEqual({ kind: "month", month: "2025-12" });
  });

  it("comparação de ano oferece os outros anos, sempre com o anterior", () => {
    expect(compareOptions({ kind: "year", year: 2026 }, [2026])).toEqual([
      { kind: "year", year: 2025 },
    ]);
  });
});

describe("reportHref", () => {
  const filters = parseReportFilters(
    { aba: "comparar", mes: "2026-12", conta: ID, comparar: "2025-12" },
    CURRENT,
  );

  it("mantém filtros e comparação", () => {
    expect(reportHref(filters)).toBe(
      `/relatorios?aba=comparar&ano=2026&mes=12&conta=${ID}&comparar=2025-12`,
    );
  });

  it("trocar de período descarta a comparação escolhida", () => {
    expect(reportHref(filters, { period: { kind: "year", year: 2026 } })).toBe(
      `/relatorios?aba=comparar&ano=2026&mes=&conta=${ID}`,
    );
  });

  it("aba Mensal não aparece na URL e o tipo só vale em Por categoria", () => {
    expect(reportHref({ ...filters, flow: "income" }, { tab: "mensal" })).toBe(
      `/relatorios?ano=2026&mes=12&conta=${ID}`,
    );
    expect(reportHref({ ...filters, flow: "income" }, { tab: "categorias" })).toContain(
      "tipo=receita",
    );
  });
});

describe("totais de período (mesmas regras do painel)", () => {
  it("um mês dá o mesmo que monthTotals", () => {
    expect(periodTotals(rows, ["2026-12"])).toEqual(monthTotals(rows, "2026-12"));
  });

  it("vários meses somam receitas, despesas, pendentes e resultado", () => {
    expect(periodTotals(rows, ["2026-11", "2026-12"])).toEqual({
      income: { totalCents: 520000, pendingCents: 20000 },
      expense: { totalCents: 280000, pendingCents: 150000 },
      resultCents: 240000,
    });
  });

  it("mês repetido não é somado duas vezes", () => {
    expect(periodTotals(rows, ["2026-12", "2026-12"])).toEqual(monthTotals(rows, "2026-12"));
  });
});

describe("totalsByCategory", () => {
  it("agrupa o tipo pedido nos meses pedidos, do maior para o menor", () => {
    const slices = totalsByCategory(rows, ["2026-11", "2026-12"], "expense", categories);
    expect(slices.map((slice) => [slice.name, slice.totalCents])).toEqual([
      ["Moradia", 150000],
      ["Alimentação", 130000],
    ]);
    expect(slices[0]?.share).toBeCloseTo(150000 / 280000);
  });

  it("receitas", () => {
    expect(totalsByCategory(rows, ["2026-11"], "income", categories)).toEqual([
      { id: "sal", name: "Salário", color: "#16A36A", totalCents: 20000, share: 1 },
    ]);
  });
});

describe("compareByCategory", () => {
  it("junta as categorias dos dois períodos, com zero onde faltam", () => {
    const result = compareByCategory(
      { rows, months: ["2026-12"] },
      { rows, months: ["2025-12"] },
      "expense",
      categories,
    );
    expect(result).toEqual([
      {
        id: "mor",
        name: "Moradia",
        color: "#A7B4AB",
        currentCents: 150000,
        comparedCents: 140000,
        differenceCents: 10000,
      },
      {
        id: "ali",
        name: "Alimentação",
        color: "#F18B8B",
        currentCents: 30000,
        comparedCents: 0,
        differenceCents: 30000,
      },
    ]);
  });

  it("categoria só no período comparado tem diferença negativa", () => {
    const [row] = compareByCategory(
      { rows, months: ["2026-10"] },
      { rows, months: ["2026-11"] },
      "expense",
      categories,
    );
    expect(row).toMatchObject({ currentCents: 0, comparedCents: 100000, differenceCents: -100000 });
  });
});
