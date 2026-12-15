"use client";

import { useActionState, useId } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormMessage } from "@/components/shared/form-message";
import { useSaved } from "@/components/shared/use-saved";
import { Button } from "@/components/ui/button";
import { AmountField, NotesField } from "@/features/transactions/components/fields";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput, formatCents } from "@/lib/money";
import { saveContributionAction } from "../actions";
import type { ContributionRow } from "../queries";
import type { ContributionKind } from "../schemas";

type ContributionFormProps = {
  goalId: string;
  kind: ContributionKind;
  /** Saldo atual da meta, para avisar o limite da retirada. */
  savedCents: number;
  initial?: ContributionRow;
};

/** Aporte (dinheiro guardado na meta) ou retirada (dinheiro tirado dela). */
export function ContributionForm({ goalId, kind, savedCents, initial }: ContributionFormProps) {
  const [state, formAction, pending] = useActionState(saveContributionAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();
  useSaved(state);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <input type="hidden" name="goalId" value={goalId} />
      <input type="hidden" name="kind" value={kind} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {kind === "withdrawal" ? (
        <p className="text-sm text-muted-foreground">
          Saldo da meta:{" "}
          <span className="font-medium text-foreground">{formatCents(savedCents)}</span>. A retirada
          não pode passar dele.
        </p>
      ) : null}
      <AmountField
        id={`${formId}-valor`}
        tone={kind === "deposit" ? "income" : "expense"}
        autoFocus={!initial}
        defaultValue={values?.amount ?? (initial ? centsToInput(initial.amountCents) : "")}
        errors={fieldErrors?.amount}
      />
      <DateField
        id={`${formId}-data`}
        name="occurredOn"
        label="Data"
        defaultValue={values?.occurredOn ?? formatDate(initial?.occurredOn ?? todayIso())}
        errors={fieldErrors?.occurredOn}
      />
      <NotesField
        id={`${formId}-obs`}
        defaultValue={values?.notes ?? initial?.notes ?? ""}
        errors={fieldErrors?.notes}
      />
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending
          ? "Salvando…"
          : initial
            ? "Salvar"
            : kind === "deposit"
              ? "Registrar aporte"
              : "Registrar retirada"}
      </Button>
    </form>
  );
}
