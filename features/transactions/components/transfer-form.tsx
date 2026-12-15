"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { saveTransferAction } from "../actions";
import type { AccountOption, TransactionFormOptions, TransferListItem } from "../queries";
import { DEFAULT_TRANSFER_DESCRIPTION } from "../schemas";
import { AmountField, NotesField } from "./fields";

type TransferFormProps = {
  options: TransactionFormOptions;
  /** Transferência a editar; sem ela, o formulário cria uma nova. */
  initial?: TransferListItem;
  onSaved?: () => void;
};

/** Inclui contas arquivadas usadas pela transferência em edição. */
function accountsFor(options: TransactionFormOptions, initial?: TransferListItem): AccountOption[] {
  const list = [...options.accounts];
  if (!initial) return list;
  for (const current of [
    { id: initial.accountId, name: initial.accountName },
    { id: initial.destinationAccountId, name: initial.destinationAccountName },
  ]) {
    if (!list.some((account) => account.id === current.id)) {
      list.push({ id: current.id, name: `${current.name} (arquivada)` });
    }
  }
  return list;
}

/**
 * Transferência entre contas do usuário (Fase 7): sempre paga na data
 * informada, não conta como receita nem despesa.
 */
export function TransferForm({ options, initial, onSaved }: TransferFormProps) {
  const [state, formAction, pending] = useActionState(saveTransferAction, initialFormState);
  const amountRef = useRef<HTMLInputElement>(null);
  const formId = useId();

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;

  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  useEffect(() => {
    if (state.status !== "success") return;
    if (onSavedRef.current) onSavedRef.current();
    else amountRef.current?.focus();
  }, [state]);

  const accounts = accountsFor(options, initial);

  if (accounts.length < 2) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-dashed p-4 text-sm">
        <p className="text-muted-foreground">
          Para transferir dinheiro entre contas, cadastre pelo menos duas contas.
        </p>
        <Link href="/contas" className="font-medium text-income underline-offset-4 hover:underline">
          Cadastrar conta
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={initial?.id ?? ""} />

      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === "success" ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}

      <AmountField
        ref={amountRef}
        id={`${formId}-amount`}
        tone="neutral"
        autoFocus={!initial}
        defaultValue={values?.amount ?? (initial ? centsToInput(initial.amountCents) : "")}
        errors={fieldErrors?.amount}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField
          id={`${formId}-from`}
          name="accountId"
          label="De (sai da conta)"
          defaultValue={values?.accountId ?? initial?.accountId ?? accounts[0]?.id}
          errors={fieldErrors?.accountId}
        >
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${formId}-to`}
          name="destinationAccountId"
          label="Para (entra na conta)"
          defaultValue={
            values?.destinationAccountId ?? initial?.destinationAccountId ?? accounts[1]?.id
          }
          errors={fieldErrors?.destinationAccountId}
        >
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DateField
          id={`${formId}-date`}
          name="occurredOn"
          label="Data"
          defaultValue={values?.occurredOn ?? formatDate(initial?.occurredOn ?? todayIso())}
          errors={fieldErrors?.occurredOn}
        />
        <FormField
          id={`${formId}-description`}
          name="description"
          label="Descrição"
          autoComplete="off"
          placeholder={`Opcional: "${DEFAULT_TRANSFER_DESCRIPTION}"`}
          maxLength={200}
          defaultValue={values?.description ?? initial?.description ?? ""}
          errors={fieldErrors?.description}
        />
      </div>

      <NotesField
        id={`${formId}-notes`}
        defaultValue={values?.notes ?? initial?.notes ?? ""}
        errors={fieldErrors?.notes}
      />

      <Button type="submit" size="lg" className="mt-1 h-12 text-base" disabled={pending}>
        {pending ? "Salvando…" : initial ? "Salvar alterações" : "Registrar transferência"}
      </Button>
    </form>
  );
}
