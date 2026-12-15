"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { initialFormState, type FormState } from "@/lib/forms/form-state";

export type ActionFieldConfig = {
  name: string;
  label: string;
  type: "text" | "email" | "password";
  required?: boolean;
  autoComplete: string;
  hint?: string;
};

type ActionFormProps = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: readonly ActionFieldConfig[];
  submitLabel: string;
  pendingLabel: string;
  hiddenFields?: Record<string, string>;
  /** Esconde o formulário depois do sucesso (ex.: "enviamos um e-mail"). */
  hideOnSuccess?: boolean;
  /** Valores iniciais dos campos (ex.: nome atual no perfil). */
  defaultValues?: Record<string, string>;
  footer?: ReactNode;
  /** Botão vermelho para ações destrutivas (ex.: excluir a conta). */
  destructive?: boolean;
};

/**
 * Formulário ligado a uma Server Action, com validação no servidor, erros ao
 * lado de cada campo e mensagem de sucesso ou erro. Usado nas telas de
 * autenticação e de perfil.
 */
export function ActionForm({
  action,
  fields,
  submitLabel,
  pendingLabel,
  hiddenFields,
  hideOnSuccess = false,
  defaultValues,
  footer,
  destructive = false,
}: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;

  if (state.status === "success" && hideOnSuccess) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage tone="success">{state.message}</FormMessage>
        {footer}
      </div>
    );
  }

  return (
    // O React reinicia os campos após cada envio; por isso os valores digitados
    // voltam por defaultValue quando há erro (senhas nunca voltam).
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {hiddenFields
        ? Object.entries(hiddenFields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))
        : null}
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === "success" ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}
      {fields.map((field) => (
        <FormField
          key={field.name}
          name={field.name}
          label={field.label}
          type={field.type}
          autoComplete={field.autoComplete}
          hint={field.hint}
          required={field.required ?? true}
          defaultValue={
            field.type === "password"
              ? undefined
              : (values?.[field.name] ?? defaultValues?.[field.name])
          }
          errors={fieldErrors?.[field.name]}
        />
      ))}
      <Button
        type="submit"
        size="lg"
        variant={destructive ? "destructive" : "default"}
        className="mt-2 h-11 sm:self-start sm:px-6"
        disabled={pending}
      >
        {pending ? pendingLabel : submitLabel}
      </Button>
      {footer}
    </form>
  );
}
