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
import { savePurchaseAction } from "../purchase-actions";
import type { ExpenseCategory, PurchaseRow } from "../queries";
import { MAX_INSTALLMENTS } from "../schemas";
import { useSaved } from "@/components/shared/use-saved";

type PurchaseFormProps = {
  cardId: string;
  categories: ExpenseCategory[];
  initial?: PurchaseRow;
  /** Algumas parcelas já estão em fatura fechada: só texto e categoria mudam. */
  valuesLocked?: boolean;
};

/** Compra no cartão, à vista ou parcelada (R2). */
export function PurchaseForm({ cardId, categories, initial, valuesLocked }: PurchaseFormProps) {
  const [state, formAction, pending] = useActionState(savePurchaseAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();
  useSaved(state);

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
      {valuesLocked ? (
        <>
          <p className="rounded-xl border bg-secondary/40 px-3 py-2 text-sm text-muted-foreground">
            Há parcelas em fatura fechada: só descrição, categoria e observações podem mudar.
          </p>
          <input type="hidden" name="amount" value={centsToInput(initial?.totalCents ?? 0)} />
          <input type="hidden" name="installments" value={String(initial?.installmentCount ?? 1)} />
          <input
            type="hidden"
            name="purchaseDate"
            value={formatDate(initial?.purchaseDate ?? todayIso())}
          />
        </>
      ) : (
        <>
          <AmountField
            id={`${formId}-valor`}
            tone="expense"
            autoFocus={!initial}
            defaultValue={values?.amount ?? (initial ? centsToInput(initial.totalCents) : "")}
            errors={fieldErrors?.amount}
          />
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              id={`${formId}-parcelas`}
              name="installments"
              label="Parcelas"
              defaultValue={values?.installments ?? String(initial?.installmentCount ?? 1)}
              errors={fieldErrors?.installments}
            >
              {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "À vista" : `${n}x`}
                </option>
              ))}
            </SelectField>
            <DateField
              id={`${formId}-data`}
              name="purchaseDate"
              label="Data da compra"
              defaultValue={values?.purchaseDate ?? formatDate(initial?.purchaseDate ?? todayIso())}
              errors={fieldErrors?.purchaseDate}
            />
          </div>
        </>
      )}
      <FormField
        id={`${formId}-descricao`}
        name="description"
        label="Descrição"
        placeholder="Opcional; vazio usa a categoria"
        autoComplete="off"
        maxLength={200}
        defaultValue={values?.description ?? initial?.description ?? ""}
        errors={fieldErrors?.description}
      />
      <SelectField
        id={`${formId}-categoria`}
        name="categoryId"
        label="Categoria"
        defaultValue={values?.categoryId ?? initial?.categoryId ?? ""}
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
        {pending ? "Salvando…" : initial ? "Salvar compra" : "Registrar compra"}
      </Button>
    </form>
  );
}
