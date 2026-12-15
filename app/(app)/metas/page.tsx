import { Archive, ChevronRight, Target } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { GoalForm } from "@/features/goals/components/goal-form";
import {
  GoalAmounts,
  GoalProgressBar,
  GoalStatus,
} from "@/features/goals/components/goal-progress";
import { goalPlan } from "@/features/goals/progress";
import { listGoals, type GoalRow } from "@/features/goals/queries";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: navItems.goals.label };

// Metas financeiras (Fase 11): metas ativas com progresso, arquivadas e
// criação de uma nova.
export default function GoalsPage() {
  return (
    <>
      <PageHeader
        title={navItems.goals.label}
        description="Seus objetivos de economia, com aportes, retiradas e progresso."
      />
      <div className="grid max-w-3xl grid-cols-1 gap-6">
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-2xl" />}>
          <GoalsOverview />
        </Suspense>
      </div>
    </>
  );
}

async function GoalsOverview() {
  await connection();
  const goals = await listGoals();
  const today = todayIso();
  const active = goals.filter((goal) => goal.archivedReason === null);
  const completed = goals.filter((goal) => goal.archivedReason === "completed");
  const cancelled = goals.filter((goal) => goal.archivedReason === "cancelled");

  return (
    <div className="flex flex-col gap-6">
      {active.length === 0 ? (
        <section className="flex items-start gap-3 rounded-2xl border border-dashed bg-card/40 p-5">
          <Target className="mt-0.5 size-5 shrink-0 text-income" aria-hidden="true" />
          <div>
            <h2 className="font-semibold">
              {goals.length === 0 ? "Crie sua primeira meta" : "Nenhuma meta ativa"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Uma meta é um valor que você quer juntar, como uma reserva de emergência ou uma
              viagem. Registre cada aporte e acompanhe quanto falta.
            </p>
          </div>
        </section>
      ) : (
        <GoalList label="Suas metas" goals={active} today={today} />
      )}

      {completed.length > 0 ? (
        <ArchivedGroup title={`Concluídas (${completed.length})`}>
          <GoalList label="Metas concluídas" goals={completed} today={today} />
        </ArchivedGroup>
      ) : null}
      {cancelled.length > 0 ? (
        <ArchivedGroup title={`Arquivadas (${cancelled.length})`}>
          <GoalList label="Metas arquivadas" goals={cancelled} today={today} />
        </ArchivedGroup>
      ) : null}

      <SectionCard
        title="Nova meta"
        description="Dê um nome, o valor que quer juntar e, se quiser, até quando."
      >
        <GoalForm />
      </SectionCard>
    </div>
  );
}

function ArchivedGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl border bg-card/40">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Archive className="size-4" aria-hidden="true" />
        {title}
        <ChevronRight
          className="ml-auto size-4 transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
      </summary>
      <div className="px-2 pb-2">{children}</div>
    </details>
  );
}

function GoalList({ label, goals, today }: { label: string; goals: GoalRow[]; today: string }) {
  return (
    <ul aria-label={label} className="overflow-hidden rounded-2xl border bg-card">
      {goals.map((goal) => {
        const plan = goalPlan({
          savedCents: goal.savedCents,
          targetCents: goal.targetCents,
          deadline: goal.deadline,
          today,
        });
        return (
          <li key={goal.id} className="border-b last:border-b-0">
            <Link
              href={`/metas/${goal.id}`}
              aria-label={goal.name}
              className="flex items-center gap-3 px-4 py-4 transition-colors outline-none hover:bg-secondary/60 focus-visible:bg-secondary/60"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="truncate text-sm font-medium">{goal.name}</span>
                <GoalAmounts goal={goal} />
                <GoalProgressBar goal={goal} plan={plan} />
                <GoalStatus goal={goal} plan={plan} />
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
