import { MoneyText } from "@/components/shared/money-text";
import { SectionCard } from "@/components/shared/section-card";
import { IncomeExpenseChart } from "@/features/dashboard/components/income-expense-chart";
import { monthlySeries, periodTotals, type SummaryRow } from "@/features/dashboard/summary";
import { capitalizeFirst, formatMonthLong, type MonthKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { periodLabel, periodMonths, type ReportPeriod } from "../filters";
import { ReportTotals } from "./report-totals";
import { ScrollTable } from "@/components/shared/scroll-table";

type MonthlyReportProps = {
  period: ReportPeriod;
  /** Os 12 meses do ano do período. */
  months: MonthKey[];
  rows: SummaryRow[];
};

/** Aba Mensal: totais do período e receitas, despesas e resultado mês a mês. */
export function MonthlyReport({ period, months, rows }: MonthlyReportProps) {
  const series = monthlySeries(rows, months);
  const year = months[0]?.slice(0, 4) ?? "";
  const yearTotals = periodTotals(rows, months);
  const selected = period.kind === "month" ? period.month : null;

  return (
    <div className="flex flex-col gap-6">
      <ReportTotals totals={periodTotals(rows, periodMonths(period))} label={periodLabel(period)} />

      <SectionCard
        title={`Receitas x despesas em ${year}`}
        description="Por mês em que ocorreram, incluindo pendentes."
      >
        <IncomeExpenseChart data={series} />
      </SectionCard>

      <SectionCard title={`Mês a mês em ${year}`} description="Resultado = receitas − despesas.">
        <ScrollTable label={`Tabela mensal de ${year}`} className="-mx-5 px-5 md:mx-0 md:px-0">
          <table className="w-full min-w-md text-sm">
            <caption className="sr-only">Receitas, despesas e resultado por mês de {year}</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Mês
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Receitas
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Despesas
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Resultado
                </th>
              </tr>
            </thead>
            <tbody>
              {series.map((point) => (
                <tr
                  key={point.month}
                  aria-current={point.month === selected ? "true" : undefined}
                  className={cn(
                    "border-b border-border/60",
                    point.month === selected && "bg-secondary/60",
                  )}
                >
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                    {capitalizeFirst(formatMonthLong(point.month).replace(/ de \d{4}$/, ""))}
                  </th>
                  <td className="py-2.5 pr-3 text-right">
                    <MoneyText cents={point.incomeCents} tone="income" className="font-medium" />
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    <MoneyText cents={point.expenseCents} tone="expense" className="font-medium" />
                  </td>
                  <td className="py-2.5 text-right">
                    <MoneyText
                      cents={point.incomeCents - point.expenseCents}
                      tone="auto"
                      className="font-medium"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="pt-3 pr-3 text-left">
                  Total
                </th>
                <td className="pt-3 pr-3 text-right">
                  <MoneyText cents={yearTotals.income.totalCents} tone="income" />
                </td>
                <td className="pt-3 pr-3 text-right">
                  <MoneyText cents={yearTotals.expense.totalCents} tone="expense" />
                </td>
                <td className="pt-3 text-right">
                  <MoneyText cents={yearTotals.resultCents} tone="auto" />
                </td>
              </tr>
            </tfoot>
          </table>
        </ScrollTable>
      </SectionCard>
    </div>
  );
}
