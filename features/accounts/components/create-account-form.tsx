"use client";

import { useActionState } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { createAccountAction } from "../actions";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES } from "../schemas";

export function CreateAccountForm() {
  const [state, formAction, pending] = useActionState(createAccountAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === "success" ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id="conta-nome"
          name="name"
          label="Nome da conta"
          placeholder="Ex.: Conta principal"
          autoComplete="off"
          maxLength={100}
          defaultValue={values?.name ?? ""}
          errors={fieldErrors?.name}
        />
        <FormField
          id="conta-banco"
          name="bankName"
          label="Banco"
          placeholder="Opcional"
          autoComplete="off"
          maxLength={100}
          defaultValue={values?.bankName ?? ""}
          errors={fieldErrors?.bankName}
        />
        <SelectField
          id="conta-tipo"
          name="type"
          label="Tipo"
          defaultValue={values?.type ?? "checking"}
          errors={fieldErrors?.type}
        >
          {ACCOUNT_TYPES.map((type) => (
            <option key={type} value={type}>
              {ACCOUNT_TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>
        <FormField
          id="conta-saldo"
          name="initialBalance"
          label="Saldo inicial (R$)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          hint="Use o sinal de menos se a conta começa negativa."
          defaultValue={values?.initialBalance ?? ""}
          errors={fieldErrors?.initialBalance}
        />
        <DateField
          id="conta-data"
          name="initialBalanceDate"
          label="Data do saldo inicial"
          hint="Movimentações a partir desta data mudam o saldo."
          defaultValue={values?.initialBalanceDate ?? formatDate(todayIso())}
          errors={fieldErrors?.initialBalanceDate}
        />
      </div>
      <Button type="submit" size="lg" className="h-11 sm:self-start sm:px-6" disabled={pending}>
        {pending ? "Cadastrando…" : "Cadastrar conta"}
      </Button>
    </form>
  );
}
