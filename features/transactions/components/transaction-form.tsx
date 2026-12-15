"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { DateField } from "@/components/shared/date-field";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatDate, todayIso } from "@/lib/dates";
import { initialFormState } from "@/lib/forms/form-state";
import { centsToInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveTransactionAction } from "../actions";
import type { TransactionFormOptions, TransactionListItem } from "../queries";
import type { FlowType } from "../schemas";

/** Categoria usada por padrão no lançamento rápido, por tipo (P6). */
const FALLBACK_CATEGORY: Record<FlowType, string> = {
  expense: "Outros",
  income: "Outras receitas",
};

const typeLabels: Record<FlowType, string> = { expense: "Despesa", income: "Receita" };

type TransactionFormProps = {
  options: TransactionFormOptions;
  /** Movimentação a editar; sem ela, o formulário cria uma nova. */
  initial?: TransactionListItem;
  /** Chamado depois de salvar com sucesso (ex.: fechar a folha de edição). */
  onSaved?: () => void;
};

export function TransactionForm({ options, initial, onSaved }: TransactionFormProps) {
  const [state, formAction, pending] = useActionState(saveTransactionAction, initialFormState);
  const [type, setType] = useState<FlowType>(initial?.type ?? "expense");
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

  const categories = options.categories.filter((category) => category.kind === type);
  const defaultCategoryId =
    values?.categoryId ??
    (initial?.type === type ? initial.categoryId : undefined) ??
    categories.find((category) => category.isDefault && category.name === FALLBACK_CATEGORY[type])
      ?.id ??
    categories[0]?.id;
  const today = todayIso();

  if (options.accounts.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-dashed p-4 text-sm">
        <p className="text-muted-foreground">
          Para registrar receitas e despesas, cadastre primeiro uma conta (banco, poupança ou
          carteira).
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
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="status" value={status} />

      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      {state.status === "success" ? (
        <FormMessage tone="success">{state.message}</FormMessage>
      ) : null}

      <Segmented
        label="Tipo"
        value={type}
        onChange={(value) => setType(value)}
        options={[
          { value: "expense", label: "Despesa", activeClass: "bg-expense/20 text-expense" },
          { value: "income", label: "Receita", activeClass: "bg-income/15 text-income" },
        ]}
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${formId}-amount`}>Valor</Label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lg text-muted-foreground">
            R$
          </span>
          <input
            ref={amountRef}
            id={`${formId}-amount`}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            // Valor em destaque (seção 8): o campo principal do lançamento.
            autoFocus={!initial}
            defaultValue={values?.amount ?? (initial ? centsToInput(initial.amountCents) : "")}
            aria-invalid={Boolean(fieldErrors?.amount) || undefined}
            aria-describedby={fieldErrors?.amount ? `${formId}-amount-erro` : undefined}
            className={cn(
              "h-14 w-full rounded-xl border border-input bg-input/30 pr-3 pl-12 text-2xl font-semibold tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive/50",
              type === "expense" ? "text-expense" : "text-income",
            )}
          />
        </div>
        {fieldErrors?.amount ? (
          <p id={`${formId}-amount-erro`} className="text-xs text-expense">
            {fieldErrors.amount[0]}
          </p>
        ) : null}
      </div>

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
          defaultValue={values?.accountId ?? initial?.accountId ?? options.accounts[0]?.id}
          errors={fieldErrors?.accountId}
        >
          {options.accounts.map((account) => (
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
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${formId}-notes`}>Observações</Label>
          <textarea
            id={`${formId}-notes`}
            name="notes"
            rows={3}
            maxLength={500}
            defaultValue={values?.notes ?? initial?.notes ?? ""}
            aria-invalid={Boolean(fieldErrors?.notes) || undefined}
            className="min-h-20 w-full rounded-lg border border-input bg-input/30 px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          {fieldErrors?.notes ? (
            <p className="text-xs text-expense">{fieldErrors.notes[0]}</p>
          ) : null}
        </div>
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

type SegmentedOption<T extends string> = { value: T; label: string; activeClass?: string };

/** Escolha entre poucas opções, como botões de rádio (acessível por teclado). */
function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm leading-none font-medium select-none">{label}</legend>
      <div className="grid h-11 grid-flow-col gap-1 rounded-xl border bg-input/30 p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
              value === option.value && (option.activeClass ?? "bg-secondary text-foreground"),
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
