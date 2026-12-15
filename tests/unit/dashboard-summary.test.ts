import { describe, expect, it } from "vitest";
import {
  expensesByCategory,
  monthlySeries,
  monthTotals,
  percentChange,
  toSummaryRow,
  type SummaryRow,
} from "@/features/dashboard/summary";

const rows: SummaryRow[] = [
  { month: "2026-12", type: "income", status: "paid", categoryId: "sal", totalCents: 500000 },
  { month: "2026-12", type: "income", status: "pending", categoryId: "fre", totalCents: 80000 },
  { month: "2026-12", type: "expense", status: "paid", categoryId: "ali", totalCents: 30000 },
  { month: "2026-12", type: "expense", status: "pending", categoryId: "mor", totalCents: 150000 },
  { month: "2026-11", type: "expense", status: "paid", categoryId: "ali", totalCents: 100000 },
];

describe("monthTotals (P2: pagos + pendentes, pendente à parte)", () => {
  it("soma pagos e pendentes e separa o pendente", () => {
    expect(monthTotals(rows, "2026-12")).toEqual({
      income: { totalCents: 580000, pendingCents: 80000 },
      expense: { totalCents: 180000, pendingCents: 150000 },
      resultCents: 400000,
    });
  });
  it("mês sem dados dá zero", () => {
    expect(monthTotals(rows, "2026-10").resultCents).toBe(0);
  });
});

describe("percentChange", () => {
  it("calcula a variação", () => {
    expect(percentChange(180000, 120000)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
  });
  it("sem base de comparação devolve null", () => {
    expect(percentChange(100, 0)).toBeNull();
  });
});

describe("monthlySeries", () => {
  it("preenche meses vazios com zero, na ordem pedida", () => {
    expect(monthlySeries(rows, ["2026-10", "2026-11", "2026-12"])).toEqual([
      { month: "2026-10", label: "out", incomeCents: 0, expenseCents: 0 },
      { month: "2026-11", label: "nov", incomeCents: 0, expenseCents: 100000 },
      { month: "2026-12", label: "dez", incomeCents: 580000, expenseCents: 180000 },
    ]);
  });
});

describe("expensesByCategory", () => {
  it("ordena da maior para a menor, com participação", () => {
    const slices = expensesByCategory(rows, "2026-12", [
      { id: "mor", name: "Moradia", color: "#111111" },
      { id: "ali", name: "Alimentação", color: "#222222" },
    ]);
    expect(slices.map((slice) => [slice.name, slice.totalCents])).toEqual([
      ["Moradia", 150000],
      ["Alimentação", 30000],
    ]);
    expect(slices[0]?.share).toBeCloseTo(150000 / 180000);
  });
  it("sem despesas devolve lista vazia", () => {
    expect(expensesByCategory(rows, "2026-10", [])).toEqual([]);
  });
});

describe("toSummaryRow", () => {
  it("descarta tipos e situações desconhecidos", () => {
    const base = { month: "2026-12-01", category_id: null, total_cents: 1 };
    expect(toSummaryRow({ ...base, type: "transfer", status: "paid" })).toBeNull();
    expect(toSummaryRow({ ...base, type: "income", status: "x" })).toBeNull();
    expect(toSummaryRow({ ...base, type: "income", status: "paid" })?.month).toBe("2026-12");
  });
});
