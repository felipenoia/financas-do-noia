"use client";

import { ChevronDown } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { Segmented } from "@/components/shared/segmented";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveTransactionAction } from "../actions";
import { AmountField, NotesField } from "./fields";
import type { FlowListItem, TransactionFormOptions } from "../queries";
import type { FlowType } from "../schemas";

/** Categoria usada por padrão no lançamento rápido, por tipo (P6). */
const FALLBACK_CATEGORY: Record<FlowType, string> = {
  expense: "Outros",
  income: "Outras receitas",
};

const typeLabels: Record<FlowType, string> = { expense: "Despesa", income: "Receita" };

type TransactionFormProps = {
  /** Despesa ou receita, escolhido no seletor de tipo (EntryForm). */
  type: FlowType;
  options: TransactionFormOptions;
  /** Movimentação a editar; sem ela, o formulário cria uma nova. */
  initial?: FlowListItem;
  /** Chamado depois de salvar com sucesso (ex.: fechar a folha de edição). */
  onSaved?: () => void;
};

/**
 * Inclui na lista a opção já usada pela movimentação em edição quando ela foi
 * arquivada, para a edição não trocar a conta ou a categoria sem querer.
 */
function withCurrent<T extends { id: string; name: string }>(
  list: T[],
  current: T | undefined,
): T[] {
  if (!current || list.some((item) => item.id === current.id)) return list;
  return [...list, { ...current, name: `${current.name} (arquivada)` }];
}

export function TransactionForm({ type, options, initial, onSaved }: TransactionFormProps) {
  const [state, formAction, pending] = useActionState(saveTransactionAction, initialFormState);
  const [status, setStatus] = useState<"paid" | "pending">(initial?.status ?? "paid");
  const [moreOpen, setMoreOpen] = useState(
    Boolean(
      initial?.dueOn ||
      initial?.notes ||
      (initial?.paidOn && initial.paidOn !== initial.occurredOn),
    ),
  );
  const amountRef = useRef<HTMLInputElement>(null);
  const formId = useId();

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;

  // Guarda a função mais recente sem fazer o efeito rodar a cada render.
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  useEffect(() => {
    if (state.status !== "success") return;
    if (onSavedRef.current) {
      onSavedRef.current();
    } else {
      // Lançamento rápido: deixa pronto para o próximo valor.
      amountRef.current?.focus();
    }
  }, [state]);

  const categories = withCurrent(
    options.categories.filter((category) => category.kind === type),
    initial?.type === type
      ? {
          id: initial.categoryId,
          name: initial.categoryName,
          kind: initial.type,
          color: initial.categoryColor,
          isDefault: false,
        }
      : undefined,
  );
  const accounts = withCurrent(
    options.accounts,
    initial ? { id: initial.accountId, name: initial.accountName } : undefined,
  );
  const defaultCategoryId =
    values?.categoryId ??
    (initial?.type === type ? initial.categoryId : undefined) ??
    categories.find((category) => category.isDefault && category.name === FALLBACK_CATEGORY[type])
      ?.id ??
    categories[0]?.id;
  const today = todayIso();

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={initial?.id ?? ""} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="status" value={status} />

      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === "success" ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}

      <AmountField
        ref={amountRef}
        id={`${formId}-amount`}
        tone={type}
        autoFocus={!initial}
        defaultValue={values?.amount ?? (initial ? centsToInput(initial.amountCents) : "")}
        errors={fieldErrors?.amount}
      />

      <FormField
        id={`${formId}-description`}
        name="description"
        label="Descrição"
        autoComplete="off"
        placeholder="Opcional: usa o nome da categoria"
        maxLength={200}
        defaultValue={values?.description ?? initial?.description ?? ""}
        errors={fieldErrors?.description}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField
          // A chave troca a lista (e o padrão) quando o tipo muda.
          key={`category-${type}`}
          id={`${formId}-category`}
          name="categoryId"
          label="Categoria"
          defaultValue={defaultCategoryId}
          errors={fieldErrors?.categoryId}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${formId}-account`}
          name="accountId"
          label="Conta"
          defaultValue={values?.accountId ?? initial?.accountId ?? accounts[0]?.id}
          errors={fieldErrors?.accountId}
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
          defaultValue={values?.occurredOn ?? formatDate(initial?.occurredOn ?? today)}
          errors={fieldErrors?.occurredOn}
        />
        <Segmented
          label="Situação"
          value={status}
          onChange={(value) => setStatus(value)}
          options={[
            { value: "paid", label: type === "expense" ? "Paga" : "Recebida" },
            { value: "pending", label: "Pendente" },
          ]}
        />
      </div>

      <button
        type="button"
        onClick={() => setMoreOpen((open) => !open)}
        aria-expanded={moreOpen}
        aria-controls={`${formId}-mais`}
        className="flex items-center gap-1 self-start rounded-md text-sm font-medium text-income outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronDown
          className={cn("size-4 transition-transform", moreOpen && "rotate-180")}
          aria-hidden="true"
        />
        Mais opções
      </button>

      <div id={`${formId}-mais`} hidden={!moreOpen} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DateField
            id={`${formId}-due`}
            name="dueOn"
            label="Vencimento"
            defaultValue={values?.dueOn ?? (initial?.dueOn ? formatDate(initial.dueOn) : "")}
            errors={fieldErrors?.dueOn}
          />
          {status === "paid" ? (
            <DateField
              id={`${formId}-paid`}
              name="paidOn"
              label={type === "expense" ? "Data do pagamento" : "Data do recebimento"}
              hint="Vazio: a mesma data da movimentação."
              defaultValue={values?.paidOn ?? (initial?.paidOn ? formatDate(initial.paidOn) : "")}
              errors={fieldErrors?.paidOn}
            />
          ) : null}
        </div>
        <NotesField
          id={`${formId}-notes`}
          defaultValue={values?.notes ?? initial?.notes ?? ""}
          errors={fieldErrors?.notes}
        />
      </div>

      <Button type="submit" size="lg" className="mt-1 h-12 text-base" disabled={pending}>
        {pending
          ? "Salvando…"
          : initial
            ? "Salvar alterações"
            : `Registrar ${typeLabels[type].toLowerCase()}`}
      </Button>
    </form>
  );
}
