import { ArrowLeft, Minus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LineSheet } from "@/components/shared/line-sheet";
import { MoneyText } from "@/components/shared/money-text";
import { SheetButton } from "@/components/shared/sheet-button";
import { Skeleton } from "@/components/ui/skeleton";
import { deleteContributionAction } from "@/features/goals/actions";
import { ContributionForm } from "@/features/goals/components/contribution-form";
import { GoalActions } from "@/features/goals/components/goal-actions";
import {
  GoalAmounts,
  GoalProgressBar,
  GoalStatus,
} from "@/features/goals/components/goal-progress";
import { goalPlan } from "@/features/goals/progress";
import { getGoal, listContributions } from "@/features/goals/queries";
import { CONTRIBUTION_LABELS, goalIdSchema } from "@/features/goals/schemas";
import { formatDate, todayIso } from "@/lib/dates";
import { formatCents } from "@/lib/money";

export const metadata: Metadata = { title: "Meta" };

type GoalPageProps = { params: Promise<{ id: string }> };

// Detalhe da meta (Fase 11): progresso, aportes e retiradas, e ações (F2).
export default function GoalPage({ params }: GoalPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full max-w-3xl rounded-2xl" />}>
      <Goal params={params} />
    </Suspense>
  );
}

async function Goal({ params }: GoalPageProps) {
  const { id } = await params;
  await connection();
  if (!goalIdSchema.safeParse(id).success) notFound();

  const [goal, contributions] = await Promise.all([getGoal(id), listContributions(id)]);
  if (!goal) notFound();

  const plan = goalPlan({
    savedCents: goal.savedCents,
    targetCents: goal.targetCents,
    deadline: goal.deadline,
    today: todayIso(),
  });
  const archived = goal.archivedReason !== null;

  return (
    <div className="grid max-w-3xl grid-cols-1 gap-6">
      <Link
        href="/metas"
        className="flex w-max items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Metas
      </Link>

      <section aria-label="Resumo da meta" className="rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-tight break-words md:text-3xl">
            {goal.name}
          </h1>
          {archived ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
              {goal.archivedReason === "completed" ? "Concluída" : "Arquivada"}
            </span>
          ) : null}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <GoalAmounts goal={goal} />
          <GoalProgressBar goal={goal} plan={plan} className="h-3" />
          <GoalStatus goal={goal} plan={plan} />
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Valor desejado</dt>
            <dd className="mt-1">
              <MoneyText cents={goal.targetCents} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Falta</dt>
            <dd className="mt-1">
              <MoneyText cents={plan.remainingCents} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Data limite</dt>
            <dd className="mt-1 font-medium">
              {goal.deadline ? formatDate(goal.deadline) : "Sem data"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Por mês</dt>
            <dd className="mt-1" data-testid="por-mes">
              {plan.monthlyCents !== null && !archived ? (
                <MoneyText cents={plan.monthlyCents} />
              ) : (
                <span className="font-medium">—</span>
              )}
            </dd>
          </div>
        </dl>

        <div className="mt-6">
          <GoalActions goal={goal} reached={plan.situation === "reached"} />
        </div>
      </section>

      <section aria-label="Aportes e retiradas" className="rounded-2xl border bg-card p-5 md:p-6">
        <h2 className="text-base font-semibold">Aportes e retiradas</h2>
        {archived ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Meta {goal.archivedReason === "completed" ? "concluída" : "arquivada"}: o histórico fica
            guardado. Reative a meta para registrar ou alterar movimentos.
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <SheetButton
              variant="default"
              label={
                <>
                  <Plus aria-hidden="true" />
                  Novo aporte
                </>
              }
              title="Novo aporte"
              description={`Dinheiro guardado para "${goal.name}".`}
            >
              <ContributionForm goalId={goal.id} kind="deposit" savedCents={goal.savedCents} />
            </SheetButton>
            {goal.savedCents > 0 ? (
              <SheetButton
                label={
                  <>
                    <Minus aria-hidden="true" />
                    Retirada
                  </>
                }
                title="Retirada"
                description={`Dinheiro tirado de "${goal.name}".`}
              >
                <ContributionForm goalId={goal.id} kind="withdrawal" savedCents={goal.savedCents} />
              </SheetButton>
            ) : null}
          </div>
        )}

        {contributions.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">
            Nenhum aporte ainda. Cada valor guardado aparece aqui, com a data.
          </p>
        ) : (
          <ul
            aria-label="Histórico da meta"
            className="-mx-5 mt-6 divide-y border-y md:mx-0 md:rounded-xl md:border"
          >
            {contributions.map((item) => {
              const label = CONTRIBUTION_LABELS[item.kind];
              const signed = item.kind === "deposit" ? item.amountCents : -item.amountCents;
              const row = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatDate(item.occurredOn)}
                      {item.notes ? ` · ${item.notes}` : ""}
                    </span>
                  </span>
                  <MoneyText
                    cents={signed}
                    tone={item.kind === "deposit" ? "income" : "expense"}
                    className="text-sm"
                  />
                </>
              );
              const name = `${label} de ${formatCents(item.amountCents)} em ${formatDate(item.occurredOn)}`;
              if (archived) {
                return (
                  <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                    {row}
                  </li>
                );
              }
              return (
                <li key={item.id}>
                  <LineSheet
                    row={row}
                    label={name}
                    title={`Editar ${label.toLowerCase()}`}
                    description={`${name}.`}
                    actions={[
                      {
                        label: `Excluir ${label.toLowerCase()}`,
                        pendingLabel: "Excluindo…",
                        confirmTitle:
                          item.kind === "deposit"
                            ? "Excluir este aporte?"
                            : "Excluir esta retirada?",
                        confirmDescription: `${name} será excluíd${item.kind === "deposit" ? "o" : "a"}, e o saldo da meta muda. Essa ação não pode ser desfeita.`,
                        run: deleteContributionAction.bind(null, item.id),
                      },
                    ]}
                  >
                    <ContributionForm
                      goalId={goal.id}
                      kind={item.kind}
                      savedCents={goal.savedCents}
                      initial={item}
                    />
                  </LineSheet>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
