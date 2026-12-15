import {
  totalsByCategory,
  type CategoryInfo,
  type FlowType,
  type SummaryRow,
} from "@/features/dashboard/summary";
import type { MonthKey } from "@/lib/dates";

// Comparação entre dois períodos (aba Comparar períodos). Funções puras.

export type ComparedPeriod = { rows: readonly SummaryRow[]; months: readonly MonthKey[] };

export type CategoryComparison = {
  id: string;
  name: string;
  color: string;
  currentCents: number;
  comparedCents: number;
  /** current − compared. */
  differenceCents: number;
};

/**
 * Receitas ou despesas por categoria nos dois períodos. Categorias que só
 * aparecem num deles entram com zero no outro. Ordena pelo maior valor entre
 * os dois períodos.
 */
export function compareByCategory(
  current: ComparedPeriod,
  compared: ComparedPeriod,
  type: FlowType,
  categories: readonly CategoryInfo[],
): CategoryComparison[] {
  const a = totalsByCategory(current.rows, current.months, type, categories);
  const b = totalsByCategory(compared.rows, compared.months, type, categories);
  const byId = new Map<string, CategoryComparison>();
  for (const slice of a) {
    byId.set(slice.id, {
      id: slice.id,
      name: slice.name,
      color: slice.color,
      currentCents: slice.totalCents,
      comparedCents: 0,
      differenceCents: slice.totalCents,
    });
  }
  for (const slice of b) {
    const existing = byId.get(slice.id);
    if (existing) {
      existing.comparedCents = slice.totalCents;
      existing.differenceCents = existing.currentCents - slice.totalCents;
    } else {
      byId.set(slice.id, {
        id: slice.id,
        name: slice.name,
        color: slice.color,
        currentCents: 0,
        comparedCents: slice.totalCents,
        differenceCents: -slice.totalCents,
      });
    }
  }
  return [...byId.values()].sort(
    (x, y) =>
      Math.max(y.currentCents, y.comparedCents) - Math.max(x.currentCents, x.comparedCents) ||
      x.name.localeCompare(y.name, "pt-BR"),
  );
}
