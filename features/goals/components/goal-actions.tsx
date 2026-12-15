"use client";

import { Trophy } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormMessage } from "@/components/shared/form-message";
import { RecordActions } from "@/components/shared/record-actions";
import { Button } from "@/components/ui/button";
import { deleteGoalAction, setGoalArchivedAction } from "../actions";
import type { GoalRow } from "../queries";
import { GoalForm } from "./goal-form";

/** Concluir, editar, arquivar, reativar e excluir uma meta (F2). */
export function GoalActions({ goal, reached }: { goal: GoalRow; reached: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const archived = goal.archivedReason !== null;

  return (
    <div className="flex flex-col gap-3">
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <RecordActions
        archived={archived}
        setArchived={(value) => setGoalArchivedAction(goal.id, value ? "cancelled" : null)}
        remove={() => deleteGoalAction(goal.id)}
        afterDeleteHref="/metas"
        archiveTitle="Arquivar esta meta?"
        archiveDescription={`"${goal.name}" sai da lista principal e não recebe novos aportes. O histórico continua guardado, e você pode reativar quando quiser.`}
        deleteTitle="Excluir esta meta?"
        deleteDescription={`"${goal.name}" será excluída. Só é possível excluir metas sem aportes nem retiradas (por exemplo, criada por engano); com histórico, arquive. Essa ação não pode ser desfeita.`}
        editTitle="Editar meta"
        editDescription="Mudar o valor ou a data não altera os aportes já feitos."
        savedMessage="Meta atualizada."
        renderForm={(onSaved) => <GoalForm initial={goal} onSaved={onSaved} />}
        leading={
          !archived && reached ? (
            <ConfirmDialog
              trigger={
                <Button size="lg" className="h-10">
                  <Trophy aria-hidden="true" />
                  Concluir meta
                </Button>
              }
              title="Concluir esta meta?"
              description={`"${goal.name}" vai para as metas concluídas, com o histórico guardado. Você pode reativar quando quiser.`}
              confirmLabel="Concluir"
              confirmVariant="default"
              pendingLabel="Concluindo…"
              onConfirm={async () => {
                const result = await setGoalArchivedAction(goal.id, "completed");
                setError(result.ok ? null : result.message);
              }}
            />
          ) : null
        }
      />
    </div>
  );
}
