"use client";

import { Archive, ArchiveRestore, Check, Pencil, Trash2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/form-field";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import { initialFormState } from "@/lib/forms/form-state";
import { cn } from "@/lib/utils";
import {
  createCategoryAction,
  deleteCategoryAction,
  setCategoryArchivedAction,
  updateCategoryAction,
} from "../actions";
import type { CategoryRow } from "../queries";
import { CATEGORY_COLORS } from "../schemas";

const COLOR_NAMES: Record<(typeof CATEGORY_COLORS)[number], string> = {
  "#6EE7A5": "verde",
  "#7DD3FC": "azul",
  "#FCD34D": "amarelo",
  "#A5B4FC": "lavanda",
  "#F9A8D4": "rosa",
  "#C4B5FD": "lilás",
  "#FDBA74": "laranja",
  "#5EEAD4": "turquesa",
  "#E879F9": "magenta",
  "#BEF264": "limão",
  "#CBD5E1": "cinza-azulado",
  "#F18B8B": "vermelho",
  "#A7B4AB": "cinza",
};

type Feedback = { tone: "success" | "error"; text: string } | null;

export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const [feedback, setFeedback] = useState<Feedback>(null);

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Nova categoria" className="rounded-2xl border bg-card p-5 md:p-6">
        <h2 className="text-base font-semibold">Nova categoria</h2>
        <div className="mt-5">
          <CreateCategoryForm />
        </div>
      </section>

      <div aria-live="polite" className="empty:hidden">
        {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      </div>

      <CategoryGroup
        title="Despesas"
        categories={categories.filter((category) => category.kind === "expense")}
        onFeedback={setFeedback}
      />
      <CategoryGroup
        title="Receitas"
        categories={categories.filter((category) => category.kind === "income")}
        onFeedback={setFeedback}
      />
    </div>
  );
}

function CreateCategoryForm() {
  const [state, formAction, pending] = useActionState(createCategoryAction, initialFormState);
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
          id="nova-categoria-nome"
          name="name"
          label="Nome"
          autoComplete="off"
          maxLength={100}
          defaultValue={values?.name ?? ""}
          errors={fieldErrors?.name}
        />
        <SelectField
          id="nova-categoria-tipo"
          name="kind"
          label="Tipo"
          defaultValue={values?.kind ?? "expense"}
          errors={fieldErrors?.kind}
        >
          <option value="expense">Despesa</option>
          <option value="income">Receita</option>
        </SelectField>
      </div>
      <ColorField
        name="color"
        defaultValue={values?.color ?? CATEGORY_COLORS[0]}
        errors={fieldErrors?.color}
      />
      <Button type="submit" size="lg" className="h-11 sm:self-start sm:px-6" disabled={pending}>
        {pending ? "Criando…" : "Criar categoria"}
      </Button>
    </form>
  );
}

function CategoryGroup({
  title,
  categories,
  onFeedback,
}: {
  title: string;
  categories: CategoryRow[];
  onFeedback: (feedback: Feedback) => void;
}) {
  const active = categories.filter((category) => !category.archived);
  const archived = categories.filter((category) => category.archived);

  return (
    <section aria-label={`Categorias de ${title.toLowerCase()}`}>
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="overflow-hidden rounded-2xl border bg-card">
        {[...active, ...archived].map((category) => (
          <CategoryItem key={category.id} category={category} onFeedback={onFeedback} />
        ))}
      </ul>
    </section>
  );
}

function CategoryItem({
  category,
  onFeedback,
}: {
  category: CategoryRow;
  onFeedback: (feedback: Feedback) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();

  function toggleArchived() {
    startTransition(async () => {
      const result = await setCategoryArchivedAction(category.id, !category.archived);
      onFeedback({ tone: result.ok ? "success" : "error", text: result.message });
    });
  }

  async function remove() {
    const result = await deleteCategoryAction(category.id);
    onFeedback({ tone: result.ok ? "success" : "error", text: result.message });
  }

  return (
    <li className="border-b px-4 py-3 last:border-b-0">
      <div className="flex items-center gap-3">
        <span
          className="size-3 shrink-0 rounded-full"
          style={{ backgroundColor: category.color }}
          aria-hidden="true"
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm font-medium",
            category.archived && "text-muted-foreground line-through decoration-1",
          )}
        >
          {category.name}
          {category.archived ? <span className="sr-only"> (arquivada)</span> : null}
        </span>
        {category.isDefault ? <span className="text-xs text-muted-foreground">Padrão</span> : null}
        <div className="flex shrink-0 gap-1">
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={`Editar ${category.name}`}
            aria-expanded={editing}
            onClick={() => setEditing((open) => !open)}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            disabled={isPending}
            aria-label={
              category.archived ? `Reativar ${category.name}` : `Arquivar ${category.name}`
            }
            onClick={toggleArchived}
          >
            {category.archived ? (
              <ArchiveRestore aria-hidden="true" />
            ) : (
              <Archive aria-hidden="true" />
            )}
          </Button>
          {category.isDefault ? null : (
            <ConfirmDialog
              trigger={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  className="text-expense"
                  aria-label={`Excluir ${category.name}`}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              }
              title={`Excluir "${category.name}"?`}
              description="Só é possível excluir categorias sem movimentações. Essa ação não pode ser desfeita."
              confirmLabel="Excluir"
              pendingLabel="Excluindo…"
              onConfirm={remove}
            />
          )}
        </div>
      </div>
      {editing ? (
        <EditCategoryForm
          category={category}
          onDone={(message) => {
            setEditing(false);
            onFeedback({ tone: "success", text: message });
          }}
        />
      ) : null}
    </li>
  );
}

function EditCategoryForm({
  category,
  onDone,
}: {
  category: CategoryRow;
  onDone: (message: string) => void;
}) {
  const [state, formAction, pending] = useActionState(updateCategoryAction, initialFormState);
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const values = state.status === "error" ? state.values : undefined;
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });
  useEffect(() => {
    if (state.status === "success") onDoneRef.current(state.message);
  }, [state]);

  return (
    <form action={formAction} className="mt-4 flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={category.id} />
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <FormField
        id={`categoria-${category.id}-nome`}
        name="name"
        label="Nome"
        autoComplete="off"
        maxLength={100}
        defaultValue={values?.name ?? category.name}
        errors={fieldErrors?.name}
      />
      <ColorField
        name="color"
        defaultValue={values?.color ?? category.color}
        errors={fieldErrors?.color}
      />
      <Button type="submit" size="lg" className="h-10 sm:self-start sm:px-5" disabled={pending}>
        {pending ? "Salvando…" : "Salvar"}
      </Button>
    </form>
  );
}

/** Escolha de cor como botões de rádio (acessível por teclado e leitor de tela). */
function ColorField({
  name,
  defaultValue,
  errors,
}: {
  name: string;
  defaultValue: string;
  errors?: string[];
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm leading-none font-medium">Cor</legend>
      <div className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((color) => (
          <label
            key={color}
            className="relative grid size-9 cursor-pointer place-items-center rounded-full has-checked:ring-2 has-checked:ring-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
            style={{ backgroundColor: color }}
          >
            <input
              type="radio"
              name={name}
              value={color}
              defaultChecked={color.toLowerCase() === defaultValue.toLowerCase()}
              className="peer sr-only"
              aria-label={`Cor ${COLOR_NAMES[color]}`}
            />
            <Check
              className="hidden size-4 text-background peer-checked:block"
              aria-hidden="true"
            />
          </label>
        ))}
      </div>
      {errors?.length ? <p className="text-xs text-expense">{errors[0]}</p> : null}
    </fieldset>
  );
}
