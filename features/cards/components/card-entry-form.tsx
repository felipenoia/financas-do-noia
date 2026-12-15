"use client";

import { useActionState, useId } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { AmountField, NotesField } from "@/features/transactions/components/fields";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { saveCardEntryAction } from "../purchase-actions";
import type { ExpenseCategory, InvoiceLine } from "../queries";
import { CARD_ENTRY_KINDS, CARD_ENTRY_LABELS, type CardEntryKind } from "../schemas";

import { useSaved } from "@/components/shared/use-saved";

type CardEntryFormProps = {
  cardId: string;
  categories: ExpenseCategory[];
  initial?: InvoiceLine;
};

/** Categoria sugerida para tarifas e juros (P6: "Juros e tarifas"). */
const FEES_CATEGORY = "Juros e tarifas";

function entryKindOf(line: InvoiceLine): CardEntryKind {
  if (line.kind === "adjustment") {
    return line.direction === "credit" ? "adjustment_credit" : "adjustment_debit";
  }
  return line.kind === "installment" ? "refund" : line.kind;
}

/** Estorno, tarifa, juros ou ajuste (R2). Entra na fatura da data informada. */
export function CardEntryForm({ cardId, categories, initial }: CardEntryFormProps) {
  const [state, formAction, pending] = useActionState(saveCardEntryAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();
  useSaved(state);

  const feesCategory = categories.find((category) => category.name === FEES_CATEGORY)?.id ?? "";
  const visibleCategories = categories.filter(
    (category) => !category.archived || category.id === initial?.categoryId,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <input type="hidden" name="cardId" value={cardId} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <SelectField
        id={`${formId}-tipo`}
        name="kind"
        label="Tipo"
        defaultValue={values?.kind ?? (initial ? entryKindOf(initial) : "refund")}
        errors={fieldErrors?.kind}
        hint="Estorno e ajuste a crédito reduzem a fatura; os demais aumentam."
      >
        {CARD_ENTRY_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {CARD_ENTRY_LABELS[kind]}
          </option>
        ))}
      </SelectField>
      <AmountField
        id={`${formId}-valor`}
        tone="neutral"
        defaultValue={values?.amount ?? (initial ? centsToInput(initial.amountCents) : "")}
        errors={fieldErrors?.amount}
      />
      <DateField
        id={`${formId}-data`}
        name="postedOn"
        label="Data no extrato"
        hint="Define em qual fatura o lançamento entra."
        defaultValue={values?.postedOn ?? formatDate(initial?.postedOn ?? todayIso())}
        errors={fieldErrors?.postedOn}
      />
      <FormField
        id={`${formId}-descricao`}
        name="description"
        label="Descrição"
        placeholder="Opcional; vazio usa o tipo"
        autoComplete="off"
        maxLength={200}
        defaultValue={values?.description ?? initial?.description ?? ""}
        errors={fieldErrors?.description}
      />
      <SelectField
        id={`${formId}-categoria`}
        name="categoryId"
        label="Categoria"
        hint="Nos relatórios, o estorno reduz a despesa desta categoria."
        defaultValue={values?.categoryId ?? initial?.categoryId ?? feesCategory}
        errors={fieldErrors?.categoryId}
      >
        <option value="" disabled>
          Escolha a categoria
        </option>
        {visibleCategories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
            {category.archived ? " (arquivada)" : ""}
          </option>
        ))}
      </SelectField>
      <NotesField
        id={`${formId}-obs`}
        defaultValue={values?.notes ?? initial?.notes ?? ""}
        errors={fieldErrors?.notes}
      />
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending ? "Salvando…" : initial ? "Salvar lançamento" : "Registrar lançamento"}
      </Button>
    </form>
  );
}
