import { MoneyText } from "@/components/shared/money-text";
import { StatCard } from "@/features/dashboard/components/summary-cards";
import { SectionCard } from "@/components/shared/section-card";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { percentChange, type MonthTotals } from "@/features/dashboard/summary";
import { capitalizeFirst } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CategoryComparison } from "../compare";
import {
  periodLabel,
  periodShortLabel,
  periodValue,
  type ReportFilters,
  type ReportPeriod,
} from "../filters";
import { ComparisonChart, type ComparisonBar } from "./comparison-chart";
import { ScrollTable } from "@/components/shared/scroll-table";

type ComparisonReportProps = {
  filters: ReportFilters;
  options: ReportPeriod[];
  current: MonthTotals;
  compared: MonthTotals;
  expenses: CategoryComparison[];
  incomes: CategoryComparison[];
};

/** Categorias com barra própria no gráfico; o resto vira "Outras". */
const CHART_CATEGORIES = 8;

const percentFormatter = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

function variation(current: number, compared: number): string {
  const change = percentChange(current, compared);
  return change === null ? "—" : `${percentFormatter.format(change)}%`;
}

function signedCents(cents: number): string {
  if (cents === 0) return formatCents(0);
  return `${cents > 0 ? "+" : "−"}${formatCents(Math.abs(cents))}`;
}

function chartBars(rows: CategoryComparison[]): ComparisonBar[] {
  const bars = rows.slice(0, CHART_CATEGORIES).map((row) => ({
    name: row.name,
    currentCents: row.currentCents,
    comparedCents: row.comparedCents,
  }));
  const rest = rows.slice(CHART_CATEGORIES);
  if (rest.length > 0) {
    bars.push({
      name: `Outras (${rest.length})`,
      currentCents: rest.reduce((sum, row) => sum + row.currentCents, 0),
      comparedCents: rest.reduce((sum, row) => sum + row.comparedCents, 0),
    });
  }
  return bars;
}

/** Aba Comparar períodos: totais e categorias lado a lado, com a diferença. */
export function ComparisonReport({
  filters,
  options,
  current,
  compared,
  expenses,
  incomes,
}: ComparisonReportProps) {
  const currentLabel = capitalizeFirst(periodLabel(filters.period));
  const comparedLabel = capitalizeFirst(periodLabel(filters.compareTo));
  const currentShort = periodShortLabel(filters.period);
  const comparedShort = periodShortLabel(filters.compareTo);
  const { period } = filters;

  return (
    <div className="flex flex-col gap-6">
      <form
        method="get"
        action="/relatorios"
        aria-label="Período de comparação"
        className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-end md:p-5"
      >
        <input type="hidden" name="aba" value="comparar" />
        <input
          type="hidden"
          name="ano"
          value={period.kind === "month" ? period.month.slice(0, 4) : String(period.year)}
        />
        <input
          type="hidden"
          name="mes"
          value={period.kind === "month" ? period.month.slice(5, 7) : ""}
        />
        {filters.categoryId ? (
          <input type="hidden" name="categoria" value={filters.categoryId} />
        ) : null}
        {filters.accountId ? <input type="hidden" name="conta" value={filters.accountId} /> : null}
        <div className="flex-1">
          <SelectField
            name="comparar"
            id="comparar-com"
            label={`Comparar ${periodLabel(period)} com`}
            defaultValue={periodValue(filters.compareTo)}
          >
            {options.map((option) => (
              <option key={periodValue(option)} value={periodValue(option)}>
                {capitalizeFirst(periodLabel(option))}
              </option>
            ))}
          </SelectField>
        </div>
        <Button type="submit" size="lg" className="h-11 px-4">
          Comparar
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TotalCard
          label="Receitas"
          current={current.income.totalCents}
          compared={compared.income.totalCents}
          comparedShort={comparedShort}
          tone="income"
        />
        <TotalCard
          label="Despesas"
          current={current.expense.totalCents}
          compared={compared.expense.totalCents}
          comparedShort={comparedShort}
          tone="expense"
        />
        <TotalCard
          label="Resultado"
          current={current.resultCents}
          compared={compared.resultCents}
          comparedShort={comparedShort}
          tone="auto"
        />
      </div>

      <CategorySection
        title="Despesas por categoria"
        rows={expenses}
        currentLabel={currentLabel}
        comparedLabel={comparedLabel}
        currentShort={currentShort}
        comparedShort={comparedShort}
        emptyText="Nenhuma despesa nos dois períodos."
      />
      <CategorySection
        title="Receitas por categoria"
        rows={incomes}
        currentLabel={currentLabel}
        comparedLabel={comparedLabel}
        currentShort={currentShort}
        comparedShort={comparedShort}
        emptyText="Nenhuma receita nos dois períodos."
      />
    </div>
  );
}

/** Total do período escolhido, com o comparado e a diferença logo abaixo. */
function TotalCard({
  label,
  current,
  compared,
  comparedShort,
  tone,
}: {
  label: string;
  current: number;
  compared: number;
  comparedShort: string;
  tone: "income" | "expense" | "auto";
}) {
  return (
    <StatCard
      label={label}
      value={<MoneyText cents={current} tone={tone} />}
      comparison={
        <p className="text-xs font-medium tabular-nums">
          {signedCents(current - compared)}{" "}
          <span className="text-muted-foreground">({variation(current, compared)})</span>
        </p>
      }
      footnote={`Em ${comparedShort}: ${formatCents(compared)}. Incluindo pendentes.`}
    />
  );
}

function CategorySection({
  title,
  rows,
  currentLabel,
  comparedLabel,
  currentShort,
  comparedShort,
  emptyText,
}: {
  title: string;
  rows: CategoryComparison[];
  currentLabel: string;
  comparedLabel: string;
  currentShort: string;
  comparedShort: string;
  emptyText: string;
}) {
  return (
    <SectionCard title={title} description={`${currentLabel} comparado com ${comparedLabel}.`}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <>
          <ComparisonChart
            data={chartBars(rows)}
            currentLabel={currentLabel}
            comparedLabel={comparedLabel}
          />
          <ScrollTable label={`Tabela: ${title}`} className="-mx-5 mt-5 px-5 md:mx-0 md:px-0">
            <table className="w-full min-w-xs text-sm">
              <caption className="sr-only">
                {title}: {currentLabel} comparado com {comparedLabel}
              </caption>
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Categoria
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    {currentShort}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium sm:pr-3">
                    {comparedShort}
                  </th>
                  <th scope="col" className="hidden py-2 text-right font-medium sm:table-cell">
                    Diferença
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                      <span className="flex items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: row.color }}
                          aria-hidden="true"
                        />
                        {row.name}
                      </span>
                    </th>
                    <td className="py-2.5 pr-3 text-right tabular-nums">
                      {formatCents(row.currentCents)}
                    </td>
                    <td className="py-2.5 text-right tabular-nums sm:pr-3">
                      {formatCents(row.comparedCents)}
                    </td>
                    <td
                      className={cn(
                        "hidden py-2.5 text-right tabular-nums sm:table-cell",
                        row.differenceCents === 0 && "text-muted-foreground",
                      )}
                    >
                      {signedCents(row.differenceCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </>
      )}
    </SectionCard>
  );
}
