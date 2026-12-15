"use client";

import { AlertTriangle, CopyCheck } from "lucide-react";
import { memo, useCallback, useState, useTransition } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { MoneyText } from "@/components/shared/money-text";
import { Button } from "@/components/ui/button";
import type { CategoryOption } from "@/features/transactions/queries";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ImportPreview, PreviewRow } from "../preview";
import type { ConfirmImportInput } from "../schemas";

/** Categoria usada no botão "preencher as sem categoria", por tipo (P6). */
const FALLBACK_CATEGORY = { expense: "Outros", income: "Outras receitas" } as const;
const SKIPPED_SHOWN = 20;

type RowEdit = { selected: boolean; description: string; categoryId: string };

type PreviewTableProps = {
  preview: ImportPreview;
  categories: CategoryOption[];
  onCancel: () => void;
  onConfirm: (payload: ConfirmImportInput) => Promise<{ ok: boolean; message: string }>;
};

/** Prévia: conferir, editar descrição e categoria, desmarcar e confirmar. */
export function PreviewTable({ preview, categories, onCancel, onConfirm }: PreviewTableProps) {
  const [edits, setEdits] = useState<RowEdit[]>(() =>
    preview.rows.map((row) => ({
      selected: row.selected,
      description: row.description,
      categoryId: row.categoryId ?? "",
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const update = useCallback((index: number, change: Partial<RowEdit>) => {
    setEdits((current) =>
      current.map((edit, position) => (position === index ? { ...edit, ...change } : edit)),
    );
  }, []);

  const chosen = preview.rows.flatMap((row, index) => {
    const edit = edits[index];
    return edit?.selected ? [{ row, edit }] : [];
  });
  const missingCategory = chosen.filter(({ edit }) => edit.categoryId === "").length;
  const income = chosen.reduce(
    (sum, { row }) => (row.amountCents > 0 ? sum + row.amountCents : sum),
    0,
  );
  const expense = chosen.reduce(
    (sum, { row }) => (row.amountCents < 0 ? sum - row.amountCents : sum),
    0,
  );
  const duplicates = preview.rows.filter(
    (row) => row.duplicate && row.duplicate.level !== "possible",
  ).length;

  function fillMissingCategories() {
    const fallback = {
      expense: categories.find(
        (item) => item.kind === "expense" && item.name === FALLBACK_CATEGORY.expense,
      )?.id,
      income: categories.find(
        (item) => item.kind === "income" && item.name === FALLBACK_CATEGORY.income,
      )?.id,
    };
    setEdits((current) =>
      current.map((edit, index) => {
        const row = preview.rows[index];
        if (!row || edit.categoryId !== "") return edit;
        return { ...edit, categoryId: fallback[row.kind] ?? "" };
      }),
    );
  }

  function confirm() {
    if (chosen.length === 0) {
      setError("Marque pelo menos uma movimentação para importar.");
      return;
    }
    if (missingCategory > 0) {
      setError(
        missingCategory === 1
          ? "Escolha a categoria da linha marcada sem categoria."
          : `Escolha a categoria das ${missingCategory} linhas marcadas sem categoria.`,
      );
      return;
    }
    if (chosen.some(({ edit }) => edit.description.trim() === "")) {
      setError("Toda linha marcada precisa de descrição.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await onConfirm({
          accountId: preview.accountId,
          fileName: preview.fileName,
          fileType: preview.fileType,
          fileSha256: preview.fileSha256,
          rowsTotal: preview.rowsTotal,
          mapping: preview.mapping,
          rows: chosen.map(({ row, edit }) => ({
            date: row.date,
            amountCents: row.amountCents,
            description: edit.description.trim(),
            categoryId: edit.categoryId,
            externalId: row.externalId,
          })),
        });
        if (!result.ok) setError(result.message);
      } catch {
        setError("Não foi possível importar. Tente de novo.");
      }
    });
  }

  const expenseCategories = categories.filter((item) => item.kind === "expense");
  const incomeCategories = categories.filter((item) => item.kind === "income");

  return (
    <section aria-label="Prévia da importação" className="flex flex-col gap-4">
      <div className="rounded-2xl border bg-card p-5 md:p-6">
        <h2 className="text-base font-semibold">Confira antes de importar</h2>
        <p className="mt-1 text-sm break-words text-muted-foreground">
          {preview.fileName} · conta {preview.accountName} · {preview.rows.length}{" "}
          {preview.rows.length === 1 ? "movimentação lida" : "movimentações lidas"}
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">Marcadas</dt>
            <dd className="text-sm font-semibold sm:text-base">{chosen.length}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Entradas</dt>
            <dd>
              <MoneyText
                cents={income}
                tone="income"
                className="block truncate text-sm sm:text-base"
              />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Saídas</dt>
            <dd>
              <MoneyText
                cents={-expense}
                tone="expense"
                className="block truncate text-sm sm:text-base"
              />
            </dd>
          </div>
        </dl>
      </div>

      {preview.repeatedFileOn ? (
        <Notice>
          Este mesmo arquivo já foi importado nesta conta em{" "}
          {formatDate(preview.repeatedFileOn.slice(0, 10))}. As linhas já importadas vêm
          desmarcadas.
        </Notice>
      ) : null}
      {duplicates > 0 ? (
        <Notice>
          {duplicates === 1
            ? "1 linha parece já estar na conta e veio desmarcada."
            : `${duplicates} linhas parecem já estar na conta e vieram desmarcadas.`}{" "}
          Marque de novo se quiser importar mesmo assim.
        </Notice>
      ) : null}
      {preview.skipped.length > 0 ? (
        <details className="rounded-xl border px-4 py-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">
            {preview.skipped.length === 1
              ? "1 linha do arquivo foi ignorada"
              : `${preview.skipped.length} linhas do arquivo foram ignoradas`}{" "}
            (cabeçalho, saldo ou dado inválido)
          </summary>
          <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
            {preview.skipped.slice(0, SKIPPED_SHOWN).map((item) => (
              <li key={item.line}>
                Linha {item.line}: {item.reason}
              </li>
            ))}
            {preview.skipped.length > SKIPPED_SHOWN ? (
              <li>e mais {preview.skipped.length - SKIPPED_SHOWN}.</li>
            ) : null}
          </ul>
        </details>
      ) : null}

      {missingCategory > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-dashed p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            {missingCategory === 1
              ? "1 linha marcada está sem categoria."
              : `${missingCategory} linhas marcadas estão sem categoria.`}
          </p>
          <Button variant="secondary" size="lg" className="h-10" onClick={fillMissingCategories}>
            Usar &quot;Outros&quot; nas sem categoria
          </Button>
        </div>
      ) : null}

      <ul
        aria-label="Movimentações do arquivo"
        className="overflow-hidden rounded-2xl border bg-card"
      >
        {preview.rows.map((row, index) => {
          const edit = edits[index];
          if (!edit) return null;
          return (
            <PreviewItem
              key={`${row.line}-${index}`}
              index={index}
              row={row}
              edit={edit}
              categories={row.kind === "expense" ? expenseCategories : incomeCategories}
              onChange={update}
            />
          );
        })}
      </ul>

      <div aria-live="polite" className="empty:hidden">
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      </div>
      <div className="sticky bottom-20 flex flex-wrap gap-2 rounded-2xl border bg-background/95 p-3 backdrop-blur md:bottom-4">
        <Button
          size="lg"
          className="h-11 flex-1 px-6 sm:flex-none"
          disabled={pending}
          onClick={confirm}
        >
          {pending
            ? "Importando…"
            : chosen.length === 1
              ? "Importar 1 movimentação"
              : `Importar ${chosen.length} movimentações`}
        </Button>
        <Button
          variant="secondary"
          size="lg"
          className="h-11"
          onClick={onCancel}
          disabled={pending}
        >
          Cancelar
        </Button>
      </div>
    </section>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-expense/40 px-4 py-3 text-sm text-foreground">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-expense" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

type PreviewItemProps = {
  index: number;
  row: PreviewRow;
  edit: RowEdit;
  categories: CategoryOption[];
  onChange: (index: number, change: Partial<RowEdit>) => void;
};

/** Uma linha da prévia (memorizada: só re-renderiza quando a própria linha muda). */
const PreviewItem = memo(function PreviewItem({
  index,
  row,
  edit,
  categories,
  onChange,
}: PreviewItemProps) {
  const id = `previa-${index}`;
  const duplicate = row.duplicate;
  return (
    <li
      className={cn(
        "flex gap-3 border-b px-4 py-3 last:border-b-0",
        !edit.selected && "opacity-60",
      )}
    >
      <input
        id={`${id}-marcar`}
        type="checkbox"
        checked={edit.selected}
        onChange={(event) => onChange(index, { selected: event.target.checked })}
        aria-label={`Importar ${row.description} de ${formatDate(row.date)}`}
        className="mt-1 size-5 shrink-0 accent-[#16A36A]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs text-muted-foreground">{formatDate(row.date)}</span>
          <MoneyText
            cents={row.amountCents}
            tone={row.amountCents > 0 ? "income" : "expense"}
            className="text-sm"
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_14rem]">
          <input
            aria-label={`Descrição da linha ${row.line}`}
            value={edit.description}
            maxLength={200}
            onChange={(event) => onChange(index, { description: event.target.value })}
            className="h-10 w-full min-w-0 rounded-lg border border-input bg-input/30 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          <select
            aria-label={`Categoria da linha ${row.line}`}
            value={edit.categoryId}
            onChange={(event) => onChange(index, { categoryId: event.target.value })}
            className={cn(
              "h-10 w-full min-w-0 rounded-lg border border-input bg-input/30 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm",
              edit.categoryId === "" && "text-muted-foreground",
            )}
          >
            <option value="">Sem categoria</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        {duplicate ? (
          <p
            className={cn(
              "flex items-start gap-1.5 text-xs",
              duplicate.level === "possible" ? "text-expense" : "text-muted-foreground",
            )}
          >
            <CopyCheck className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {duplicate.level === "certain"
              ? "Já importada nesta conta."
              : duplicate.level === "probable"
                ? `Possível duplicata: "${duplicate.match.description}" em ${formatDate(duplicate.match.date)}.`
                : `Parecida com "${duplicate.match.description}" em ${formatDate(duplicate.match.date)}. Confira.`}
          </p>
        ) : null}
      </div>
    </li>
  );
});
