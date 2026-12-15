"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { saveCardAction } from "../actions";
import type { CardRow } from "../queries";

export type PaymentAccountOption = { id: string; name: string; archived: boolean };

type CardFormProps = {
  /** Contas para pagar a fatura (ativas, mais a atual se estiver arquivada). */
  accounts: PaymentAccountOption[];
  /** Cartão a editar; sem ele, o formulário cadastra um novo. */
  initial?: CardRow;
  /** Chamado depois de salvar com sucesso (ex.: fechar a folha de edição). */
  onSaved?: () => void;
};

export function CardForm({ accounts, initial, onSaved }: CardFormProps) {
  const [state, formAction, pending] = useActionState(saveCardAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const formId = useId();

  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });
  useEffect(() => {
    if (state.status === "success") onSavedRef.current?.();
  }, [state]);

  const accountOptions = accounts.filter(
    (account) => !account.archived || account.id === initial?.paymentAccountId,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === "success" ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id={`${formId}-nome`}
          name="name"
          label="Nome do cartão"
          placeholder="Ex.: Cartão principal"
          autoComplete="off"
          maxLength={100}
          defaultValue={values?.name ?? initial?.name ?? ""}
          errors={fieldErrors?.name}
        />
        <FormField
          id={`${formId}-bandeira`}
          name="brand"
          label="Bandeira"
          placeholder="Opcional, ex.: Visa"
          autoComplete="off"
          maxLength={50}
          defaultValue={values?.brand ?? initial?.brand ?? ""}
          errors={fieldErrors?.brand}
        />
        <FormField
          id={`${formId}-limite`}
          name="limit"
          label="Limite total (R$)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          defaultValue={values?.limit ?? (initial ? centsToInput(initial.limitCents) : "")}
          errors={fieldErrors?.limit}
        />
        <SelectField
          id={`${formId}-conta`}
          name="paymentAccountId"
          label="Conta que paga a fatura"
          hint="Sugerida ao registrar o pagamento."
          defaultValue={values?.paymentAccountId ?? initial?.paymentAccountId ?? ""}
          errors={fieldErrors?.paymentAccountId}
        >
          <option value="">Escolher na hora</option>
          {accountOptions.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
              {account.archived ? " (arquivada)" : ""}
            </option>
          ))}
        </SelectField>
        <FormField
          id={`${formId}-fechamento`}
          name="closingDay"
          label="Dia do fechamento"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Ex.: 3"
          maxLength={2}
          defaultValue={values?.closingDay ?? (initial ? String(initial.closingDay) : "")}
          errors={fieldErrors?.closingDay}
        />
        <FormField
          id={`${formId}-vencimento`}
          name="dueDay"
          label="Dia do vencimento"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Ex.: 10"
          maxLength={2}
          defaultValue={values?.dueDay ?? (initial ? String(initial.dueDay) : "")}
          errors={fieldErrors?.dueDay}
        />
      </div>
      <Button type="submit" size="lg" className="h-11 sm:self-start sm:px-6" disabled={pending}>
        {pending ? "Salvando…" : initial ? "Salvar alterações" : "Cadastrar cartão"}
      </Button>
    </form>
  );
}
