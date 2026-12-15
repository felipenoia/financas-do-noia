import { MoneyText } from "@/components/shared/money-text";
import { pendingNote, StatCard } from "@/features/dashboard/components/summary-cards";
import type { MonthTotals } from "@/features/dashboard/summary";

/** Receitas, despesas e resultado do período, com o pendente à parte (P2). */
export function ReportTotals({ totals, label }: { totals: MonthTotals; label: string }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <StatCard
        label={`Receitas em ${label}`}
        value={<MoneyText cents={totals.income.totalCents} tone="income" />}
        footnote={pendingNote(totals.income.pendingCents, "a receber")}
      />
      <StatCard
        label={`Despesas em ${label}`}
        value={<MoneyText cents={totals.expense.totalCents} tone="expense" />}
        footnote={pendingNote(totals.expense.pendingCents, "a pagar")}
      />
      <StatCard
        label={`Resultado em ${label}`}
        value={<MoneyText cents={totals.resultCents} tone="auto" />}
        footnote="Receitas menos despesas, incluindo pendentes."
      />
    </div>
  );
}
