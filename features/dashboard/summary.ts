// Cálculos do painel sobre as linhas da view monthly_summary. Funções puras,
// sem acesso ao banco, para poderem ser testadas isoladamente.
//
// P2 (aprovada): os totais do mês somam pagos e pendentes, mostrando à parte
// quanto ainda está pendente.

import { formatMonthShort, monthKeyOf, type MonthKey } from "@/lib/dates";

export type FlowType = "income" | "expense";

export type SummaryRow = {
  month: MonthKey;
  type: FlowType;
  status: "paid" | "pending";
  categoryId: string | null;
  totalCents: number;
};

export type FlowTotals = {
  /** Pagos + pendentes. */
  totalCents: number;
  /** Parte do total que ainda está pendente. */
  pendingCents: number;
};

export type MonthTotals = {
  income: FlowTotals;
  expense: FlowTotals;
  /** Receitas − despesas, ambos com pendentes (P2). */
  resultCents: number;
};

/**
 * Converte uma linha crua da view, descartando o que não for receita ou
 * despesa. A view já filtra, mas os tipos gerados chegam como string.
 */
export function toSummaryRow(raw: {
  month: string | null;
  type: string | null;
  status: string | null;
  category_id: string | null;
  total_cents: number | null;
}): SummaryRow | null {
  if (!raw.month) return null;
  if (raw.type !== "income" && raw.type !== "expense") return null;
  if (raw.status !== "paid" && raw.status !== "pending") return null;
  return {
    month: monthKeyOf(raw.month),
    type: raw.type,
    status: raw.status,
    categoryId: raw.category_id,
    totalCents: raw.total_cents ?? 0,
  };
}

function emptyFlow(): FlowTotals {
  return { totalCents: 0, pendingCents: 0 };
}

export function monthTotals(rows: readonly SummaryRow[], month: MonthKey): MonthTotals {
  const income = emptyFlow();
  const expense = emptyFlow();
  for (const row of rows) {
    if (row.month !== month) continue;
    const flow = row.type === "income" ? income : expense;
    flow.totalCents += row.totalCents;
    if (row.status === "pending") flow.pendingCents += row.totalCents;
  }
  return { income, expense, resultCents: income.totalCents - expense.totalCents };
}

/**
 * Variação percentual em relação ao mês anterior. Null quando não há base de
 * comparação (mês anterior zerado), para a tela não mostrar "∞%".
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export type MonthlyPoint = {
  month: MonthKey;
  label: string;
  incomeCents: number;
  expenseCents: number;
};

/** Série de receitas e despesas por mês, na ordem dos meses recebidos. */
export function monthlySeries(
  rows: readonly SummaryRow[],
  months: readonly MonthKey[],
): MonthlyPoint[] {
  return months.map((month) => {
    const totals = monthTotals(rows, month);
    return {
      month,
      label: formatMonthShort(month),
      incomeCents: totals.income.totalCents,
      expenseCents: totals.expense.totalCents,
    };
  });
}

export type CategoryInfo = { id: string; name: string; color: string };

export type CategorySlice = {
  id: string;
  name: string;
  color: string;
  totalCents: number;
  /** Fração do total de despesas do mês, de 0 a 1. */
  share: number;
};

export const UNCATEGORIZED_ID = "sem-categoria";
const UNCATEGORIZED_COLOR = "#A7B4AB";

/** Despesas do mês agrupadas por categoria, da maior para a menor. */
export function expensesByCategory(
  rows: readonly SummaryRow[],
  month: MonthKey,
  categories: readonly CategoryInfo[],
): CategorySlice[] {
  return totalsByCategory(rows, [month], "expense", categories);
}

/**
 * Receitas ou despesas dos meses indicados agrupadas por categoria, da maior
 * para a menor. `share` é a fração do total do tipo nesses meses.
 */
export function totalsByCategory(
  rows: readonly SummaryRow[],
  months: readonly MonthKey[],
  type: FlowType,
  categories: readonly CategoryInfo[],
): CategorySlice[] {
  const wanted = new Set(months);
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (!wanted.has(row.month) || row.type !== type) continue;
    const key = row.categoryId ?? UNCATEGORIZED_ID;
    totals.set(key, (totals.get(key) ?? 0) + row.totalCents);
  }
  const grandTotal = [...totals.values()].reduce((sum, value) => sum + value, 0);
  if (grandTotal === 0) return [];

  const byId = new Map(categories.map((category) => [category.id, category]));
  return [...totals.entries()]
    .map(([id, totalCents]) => {
      const category = byId.get(id);
      return {
        id,
        name: category?.name ?? "Sem categoria",
        color: category?.color ?? UNCATEGORIZED_COLOR,
        totalCents,
        share: totalCents / grandTotal,
      };
    })
    .sort((a, b) => b.totalCents - a.totalCents || a.name.localeCompare(b.name, "pt-BR"));
}

/** Totais somados de vários meses, com as mesmas regras de monthTotals (P2). */
export function periodTotals(
  rows: readonly SummaryRow[],
  months: readonly MonthKey[],
): MonthTotals {
  const total: MonthTotals = {
    income: emptyFlow(),
    expense: emptyFlow(),
    resultCents: 0,
  };
  for (const month of new Set(months)) {
    const monthly = monthTotals(rows, month);
    total.income.totalCents += monthly.income.totalCents;
    total.income.pendingCents += monthly.income.pendingCents;
    total.expense.totalCents += monthly.expense.totalCents;
    total.expense.pendingCents += monthly.expense.pendingCents;
    total.resultCents += monthly.resultCents;
  }
  return total;
}
