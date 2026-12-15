import { MoneyText } from "@/components/shared/money-text";
import { formatDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { formatPercent, type GoalPlan } from "../progress";
import type { GoalRow } from "../queries";

/** Barra de progresso da meta: o texto ao lado traz os mesmos números. */
export function GoalProgressBar({
  goal,
  plan,
  className,
}: {
  goal: GoalRow;
  plan: GoalPlan;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={`Progresso de ${goal.name}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(plan.barPercent)}
      aria-valuetext={`${formatPercent(goal.progressPercent)}: ${formatCents(goal.savedCents)} de ${formatCents(goal.targetCents)}`}
      className={cn("h-2.5 w-full overflow-hidden rounded-full bg-secondary", className)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500",
          plan.situation === "reached" ? "bg-income" : "bg-primary",
        )}
        style={{ width: `${plan.barPercent}%` }}
      />
    </div>
  );
}

/** "Guardado de valor desejado · percentual". */
export function GoalAmounts({ goal }: { goal: GoalRow }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
      <MoneyText cents={goal.savedCents} className="text-base" />
      <span className="text-muted-foreground">de {formatCents(goal.targetCents)}</span>
      <span className="ml-auto font-medium tabular-nums" data-testid="percentual-meta">
        {formatPercent(goal.progressPercent)}
      </span>
    </p>
  );
}

/** Uma linha que diz em que pé a meta está. */
export function goalStatusText(goal: GoalRow, plan: GoalPlan): string {
  if (goal.archivedReason === "completed") return "Concluída";
  if (goal.archivedReason === "cancelled") return "Arquivada";
  switch (plan.situation) {
    case "reached":
      return "Meta atingida!";
    case "overdue":
      return `Prazo encerrado em ${formatDate(goal.deadline ?? "")}: faltam ${formatCents(plan.remainingCents)}`;
    case "on_track":
      return `Faltam ${formatCents(plan.remainingCents)} até ${formatDate(goal.deadline ?? "")}: ${formatCents(plan.monthlyCents ?? 0)} por mês`;
    case "no_deadline":
      return `Faltam ${formatCents(plan.remainingCents)} · sem data limite`;
  }
}

export function GoalStatus({ goal, plan }: { goal: GoalRow; plan: GoalPlan }) {
  return (
    <p
      className={cn(
        "text-xs",
        plan.situation === "reached" || goal.archivedReason === "completed"
          ? "font-medium text-income"
          : plan.situation === "overdue" && goal.archivedReason === null
            ? "font-medium text-expense"
            : "text-muted-foreground",
      )}
    >
      {goalStatusText(goal, plan)}
    </p>
  );
}
