"use client";

import { useActionState, useId } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { useSaved } from "@/components/shared/use-saved";
import { Button } from "@/components/ui/button";
import { AmountField } from "@/features/transactions/components/fields";
import { formatDate } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { saveGoalAction } from "../actions";
import type { GoalRow } from "../queries";

type GoalFormProps = {
  /** Meta a editar; sem ela, o formulário cria uma nova. */
  initial?: GoalRow;
  /** Chamado depois de salvar (ex.: fechar a folha de edição). */
  onSaved?: () => void;
};

/** Nome, valor desejado e data limite (opcional) da meta. */
export function GoalForm({ initial, onSaved }: GoalFormProps) {
  const [state, formAction, pending] = useActionState(saveGoalAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();
  useSaved(state, onSaved);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <FormField
        id={`${formId}-nome`}
        name="name"
        label="Nome da meta"
        placeholder="Ex.: Reserva de emergência"
        autoComplete="off"
        autoFocus={!initial}
        maxLength={100}
        defaultValue={values?.name ?? initial?.name ?? ""}
        errors={fieldErrors?.name}
      />
      <AmountField
        id={`${formId}-valor`}
        tone="neutral"
        defaultValue={values?.amount ?? (initial ? centsToInput(initial.targetCents) : "")}
        errors={fieldErrors?.amount}
      />
      <DateField
        id={`${formId}-prazo`}
        name="deadline"
        label="Data limite (opcional)"
        defaultValue={values?.deadline ?? (initial?.deadline ? formatDate(initial.deadline) : "")}
        errors={fieldErrors?.deadline}
      />
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending ? "Salvando…" : initial ? "Salvar meta" : "Criar meta"}
      </Button>
    </form>
  );
}
