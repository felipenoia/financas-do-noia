"use client";

import { useActionState, useId } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { AmountField } from "@/features/transactions/components/fields";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput, formatCents } from "@/lib/money";
import { payInvoiceAction } from "../purchase-actions";
import type { PaymentAccountOption } from "./card-form";
import { useSaved } from "@/components/shared/use-saved";

type PaymentFormProps = {
  invoiceId: string;
  openCents: number;
  accounts: PaymentAccountOption[];
  defaultAccountId: string | null;
};

/** Pagamento da fatura: sai da conta, não entra como despesa (R2, F1). */
export function PaymentForm({
  invoiceId,
  openCents,
  accounts,
  defaultAccountId,
}: PaymentFormProps) {
  const [state, formAction, pending] = useActionState(payInvoiceAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();
  useSaved(state);
  const active = accounts.filter((account) => !account.archived);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="invoiceId" value={invoiceId} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Em aberto: <span className="font-medium text-foreground">{formatCents(openCents)}</span>.
        Pagamentos parciais são permitidos; acima do valor em aberto, não.
      </p>
      <AmountField
        id={`${formId}-valor`}
        tone="neutral"
        defaultValue={values?.amount ?? centsToInput(openCents)}
        errors={fieldErrors?.amount}
      />
      <SelectField
        id={`${formId}-conta`}
        name="accountId"
        label="Conta que pagou"
        defaultValue={
          values?.accountId ??
          (active.some((account) => account.id === defaultAccountId)
            ? (defaultAccountId ?? "")
            : "")
        }
        errors={fieldErrors?.accountId}
      >
        <option value="" disabled>
          Escolha a conta
        </option>
        {active.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </SelectField>
      <DateField
        id={`${formId}-data`}
        name="paidOn"
        label="Data do pagamento"
        defaultValue={values?.paidOn ?? formatDate(todayIso())}
        errors={fieldErrors?.paidOn}
      />
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending ? "Registrando…" : "Registrar pagamento"}
      </Button>
    </form>
  );
}
