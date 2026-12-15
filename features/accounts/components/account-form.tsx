"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { saveAccountAction } from "../actions";
import type { AccountRow } from "../queries";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES } from "../schemas";

type AccountFormProps = {
  /** Conta a editar; sem ela, o formulário cadastra uma nova. */
  initial?: AccountRow;
  /** Chamado depois de salvar com sucesso (ex.: fechar a folha de edição). */
  onSaved?: () => void;
};

/** Saldo inicial no formato do campo, com sinal de menos quando negativo. */
function balanceToInput(cents: number): string {
  return cents < 0 ? `-${centsToInput(-cents)}` : centsToInput(cents);
}

export function AccountForm({ initial, onSaved }: AccountFormProps) {
  const [state, formAction, pending] = useActionState(saveAccountAction, initialFormState);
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
          label="Nome da conta"
          placeholder="Ex.: Conta principal"
          autoComplete="off"
          maxLength={100}
          defaultValue={values?.name ?? initial?.name ?? ""}
          errors={fieldErrors?.name}
        />
        <FormField
          id={`${formId}-banco`}
          name="bankName"
          label="Banco"
          placeholder="Opcional"
          autoComplete="off"
          maxLength={100}
          defaultValue={values?.bankName ?? initial?.bankName ?? ""}
          errors={fieldErrors?.bankName}
        />
        <SelectField
          id={`${formId}-tipo`}
          name="type"
          label="Tipo"
          defaultValue={values?.type ?? initial?.type ?? "checking"}
          errors={fieldErrors?.type}
        >
          {ACCOUNT_TYPES.map((type) => (
            <option key={type} value={type}>
              {ACCOUNT_TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>
        <FormField
          id={`${formId}-saldo`}
          name="initialBalance"
          label="Saldo inicial (R$)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          hint="Use o sinal de menos se a conta começa negativa."
          defaultValue={
            values?.initialBalance ?? (initial ? balanceToInput(initial.initialBalanceCents) : "")
          }
          errors={fieldErrors?.initialBalance}
        />
        <DateField
          id={`${formId}-data`}
          name="initialBalanceDate"
          label="Data do saldo inicial"
          hint="Movimentações a partir desta data mudam o saldo."
          defaultValue={
            values?.initialBalanceDate ?? formatDate(initial?.initialBalanceDate ?? todayIso())
          }
          errors={fieldErrors?.initialBalanceDate}
        />
      </div>
      <Button type="submit" size="lg" className="h-11 sm:self-start sm:px-6" disabled={pending}>
        {pending ? "Salvando…" : initial ? "Salvar alterações" : "Cadastrar conta"}
      </Button>
    </form>
  );
}
