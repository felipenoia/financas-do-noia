"use client";

import { useActionState, useId } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormMessage } from "@/components/shared/form-message";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { saveInvoiceDatesAction } from "../purchase-actions";
import { useSaved } from "@/components/shared/use-saved";

type InvoiceDatesFormProps = { invoiceId: string; closingDate: string; dueDate: string };

/** Corrige as datas da fatura aberta quando o banco as muda (P4). */
export function InvoiceDatesForm({ invoiceId, closingDate, dueDate }: InvoiceDatesFormProps) {
  const [state, formAction, pending] = useActionState(saveInvoiceDatesAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();
  useSaved(state);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="invoiceId" value={invoiceId} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <DateField
        id={`${formId}-fechamento`}
        name="closingDate"
        label="Fechamento"
        defaultValue={values?.closingDate ?? formatDate(closingDate)}
        errors={fieldErrors?.closingDate}
      />
      <DateField
        id={`${formId}-vencimento`}
        name="dueDate"
        label="Vencimento"
        defaultValue={values?.dueDate ?? formatDate(dueDate)}
        errors={fieldErrors?.dueDate}
      />
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending ? "Salvando…" : "Salvar datas"}
      </Button>
    </form>
  );
}
