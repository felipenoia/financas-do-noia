import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { MoneyText } from "@/components/shared/money-text";
import { formatMonthShort, type MonthKey } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BalanceOverview } from "../queries";
import { percentChange, type MonthTotals } from "../summary";

type SummaryCardsProps = {
  balance: BalanceOverview;
  current: MonthTotals;
  previous: MonthTotals;
  previousMonth: MonthKey;
};

const percentFormatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

/** Os quatro números principais do painel, com a comparação ao mês anterior. */
export function SummaryCards({ balance, current, previous, previousMonth }: SummaryCardsProps) {
  const previousLabel = formatMonthShort(previousMonth);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Saldo atual"
        value={<MoneyText cents={balance.totalCents} tone="neutral" />}
        footnote={
          balance.accountCount === 0
            ? "Nenhuma conta cadastrada ainda."
            : `Soma de ${balance.accountCount} ${balance.accountCount === 1 ? "conta" : "contas"}, só com o que já foi pago.`
        }
        highlight
      />
      <StatCard
        label="Receitas do mês"
        value={<MoneyText cents={current.income.totalCents} tone="income" />}
        footnote={pendingNote(current.income.pendingCents, "a receber")}
        comparison={
          <PercentComparison
            current={current.income.totalCents}
            previous={previous.income.totalCents}
            previousLabel={previousLabel}
            increaseIsGood
          />
        }
      />
      <StatCard
        label="Despesas do mês"
        value={<MoneyText cents={current.expense.totalCents} tone="expense" />}
        footnote={pendingNote(current.expense.pendingCents, "a pagar")}
        comparison={
          <PercentComparison
            current={current.expense.totalCents}
            previous={previous.expense.totalCents}
            previousLabel={previousLabel}
            increaseIsGood={false}
          />
        }
      />
      <StatCard
        label="Resultado do mês"
        value={<MoneyText cents={current.resultCents} tone="auto" />}
        footnote="Receitas menos despesas, incluindo pendentes."
        comparison={
          <DifferenceComparison
            current={current.resultCents}
            previous={previous.resultCents}
            previousLabel={previousLabel}
          />
        }
      />
    </div>
  );
}

export function pendingNote(pendingCents: number, label: string): string {
  return pendingCents > 0 ? `${formatCents(pendingCents)} ainda ${label}.` : "Nada pendente.";
}

type StatCardProps = {
  label: string;
  value: ReactNode;
  footnote: string;
  comparison?: ReactNode;
  highlight?: boolean;
};

export function StatCard({ label, value, footnote, comparison, highlight }: StatCardProps) {
  return (
    <section
      aria-label={label}
      className={cn(
        "flex flex-col rounded-2xl border bg-card p-5",
        highlight && "border-primary/40 bg-linear-to-br from-primary/15 to-card",
      )}
    >
      <h2 className="text-sm text-muted-foreground">{label}</h2>
      <p className="mt-2 text-2xl md:text-[1.7rem]">{value}</p>
      {comparison ? <div className="mt-2">{comparison}</div> : null}
      <p className="mt-auto pt-3 text-xs text-muted-foreground">{footnote}</p>
    </section>
  );
}

type Trend = "up" | "down" | "flat";

const trendIcon: Record<Trend, LucideIcon> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  flat: Minus,
};

function ComparisonLine({
  trend,
  good,
  text,
}: {
  trend: Trend;
  good: boolean | null;
  text: string;
}) {
  const Icon = trendIcon[trend];
  return (
    <p
      className={cn(
        "flex items-center gap-1 text-xs font-medium",
        good === null ? "text-muted-foreground" : good ? "text-income" : "text-expense",
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {text}
    </p>
  );
}

function trendOf(difference: number): Trend {
  return difference > 0 ? "up" : difference < 0 ? "down" : "flat";
}

function PercentComparison({
  current,
  previous,
  previousLabel,
  increaseIsGood,
}: {
  current: number;
  previous: number;
  previousLabel: string;
  increaseIsGood: boolean;
}) {
  const change = percentChange(current, previous);
  if (change === null) {
    return (
      <ComparisonLine
        trend="flat"
        good={null}
        text={`Sem valores em ${previousLabel} para comparar`}
      />
    );
  }
  const trend = trendOf(current - previous);
  const good = trend === "flat" ? null : (trend === "up") === increaseIsGood;
  const text =
    trend === "flat"
      ? `Igual a ${previousLabel}`
      : `${trend === "up" ? "+" : "−"}${percentFormatter.format(Math.abs(change))}% em relação a ${previousLabel}`;
  return <ComparisonLine trend={trend} good={good} text={text} />;
}

function DifferenceComparison({
  current,
  previous,
  previousLabel,
}: {
  current: number;
  previous: number;
  previousLabel: string;
}) {
  const difference = current - previous;
  const trend = trendOf(difference);
  const text =
    trend === "flat"
      ? `Igual a ${previousLabel}`
      : `${trend === "up" ? "+" : "−"}${formatCents(Math.abs(difference))} em relação a ${previousLabel}`;
  return (
    <ComparisonLine trend={trend} good={trend === "flat" ? null : trend === "up"} text={text} />
  );
}
