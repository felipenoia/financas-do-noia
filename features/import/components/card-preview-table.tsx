"use client";

import { AlertTriangle, CopyCheck, Link2 } from "lucide-react";
import { memo, useCallback, useState, useTransition } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { MoneyText } from "@/components/shared/money-text";
import { Button } from "@/components/ui/button";
import type { CategoryOption } from "@/features/transactions/queries";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { CardImportPreview, CardPreviewRow } from "../card-preview";
import type { ConfirmCardImportInput } from "../schemas";

const FALLBACK_CATEGORY = "Outros";
const SKIPPED_SHOWN = 20;

type RowEdit = { selected: boolean; description: string; categoryId: string };

type CardPreviewTableProps = {
  preview: CardImportPreview;
  categories: CategoryOption[];
  onCancel: () => void;
  onConfirm: (payload: ConfirmCardImportInput) => Promise<{ ok: boolean; message: string }>;
};

/** Linhas que podem ser importadas (o pagamento da fatura nunca é). */
function importable(row: CardPreviewRow): boolean {
  return row.action.kind !== "payment";
}

/** Parcela de uma compra que o cartão já tem (ligar ou completar). */
function ofKnownPurchase(row: CardPreviewRow): boolean {
  return row.action.kind === "link" || row.action.kind === "complete";
}

/** O que acontece com a linha ao importar, em palavras. */
function actionNote(row: CardPreviewRow): string | null {
  const parcel = row.installment
    ? `Parcela ${row.installment.number} de ${row.installment.count}`
    : null;
  switch (row.action.kind) {
    case "payment":
      return "Pagamento da fatura: não entra como lançamento do cartão. Registre o pagamento pela fatura, com a conta que pagou.";
    case "refund":
      return "Crédito: entra como estorno e reduz a fatura.";
    case "link":
      return `${parcel} de "${row.action.purchaseDescription}", que já está no cartão: só será ligada ao extrato.`;
    case "complete":
      return `${parcel}: completa a compra "${row.action.purchaseDescription}" com as parcelas que faltam.`;
    case "purchase":
      return row.installment
        ? `${parcel}: cria a compra com as parcelas ${row.installment.number} a ${row.installment.count}, as seguintes nas próximas faturas.`
        : null;
  }
}

/** Prévia do extrato de cartão: conferir, editar e confirmar (R3). */
export function CardPreviewTable({
  preview,
  categories,
  onCancel,
  onConfirm,
}: CardPreviewTableProps) {
  const [edits, setEdits] = useState<RowEdit[]>(() =>
    preview.rows.map((row) => ({
      selected: row.selected,
      description: row.suggestedDescription,
      categoryId: row.categoryId ?? "",
    })),
  );
  const [invoiceMonth, setInvoiceMonth] = useState<string>(preview.invoiceMonth);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const update = useCallback((index: number, change: Partial<RowEdit>) => {
    setEdits((current) =>
      current.map((edit, position) => (position === index ? { ...edit, ...change } : edit)),
    );
  }, []);

  const chosen = preview.rows.flatMap((row, index) => {
    const edit = edits[index];
    return edit?.selected && importable(row) ? [{ row, edit }] : [];
  });
  // Parcela de compra que já existe usa a descrição e a categoria da compra.
  const needsCategory = ({ row }: { row: CardPreviewRow }) => !ofKnownPurchase(row);
  const missingCategory = chosen.filter(
    (item) => needsCategory(item) && item.edit.categoryId === "",
  ).length;
  const charges = chosen.reduce(
    (sum, { row }) => (row.chargeCents > 0 ? sum + row.chargeCents : sum),
    0,
  );
  const credits = chosen.reduce(
    (sum, { row }) => (row.chargeCents < 0 ? sum - row.chargeCents : sum),
    0,
  );
  const alreadyImported = preview.rows.filter((row) => row.duplicate?.level === "certain").length;
  const payments = preview.rows.filter((row) => row.action.kind === "payment").length;
  const expenseCategories = categories.filter((item) => item.kind === "expense");

  function fillMissingCategories() {
    const fallback = expenseCategories.find((item) => item.name === FALLBACK_CATEGORY)?.id ?? "";
    setEdits((current) =>
      current.map((edit) => (edit.categoryId === "" ? { ...edit, categoryId: fallback } : edit)),
    );
  }

  function confirm() {
    if (chosen.length === 0) {
      setError("Marque pelo menos uma linha para importar.");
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
    if (chosen.some((item) => !ofKnownPurchase(item.row) && item.edit.description.trim() === "")) {
      setError("Toda linha marcada precisa de descrição.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await onConfirm({
          cardId: preview.cardId,
          invoiceMonth,
          fileName: preview.fileName,
          fileType: preview.fileType,
          fileSha256: preview.fileSha256,
          rowsTotal: preview.rowsTotal,
          mapping: preview.mapping,
          rows: chosen.map(({ row, edit }) => ({
            action: row.action.kind === "refund" ? "refund" : "purchase",
            amountCents: Math.abs(row.chargeCents),
            date: row.date,
            description: ofKnownPurchase(row) ? row.suggestedDescription : edit.description.trim(),
            categoryId: ofKnownPurchase(row) ? null : edit.categoryId,
            externalId: row.externalId,
            installmentNumber: row.installment?.number ?? null,
            installmentCount: row.installment?.count ?? null,
            purchaseId:
              row.action.kind === "link" || row.action.kind === "complete"
                ? row.action.purchaseId
                : null,
          })),
        });
        if (!result.ok) setError(result.message);
      } catch {
        setError("Não foi possível importar. Tente de novo.");
      }
    });
  }

  return (
    <section aria-label="Prévia da importação" className="flex flex-col gap-4">
      <div className="rounded-2xl border bg-card p-5 md:p-6">
        <h2 className="text-base font-semibold">Confira antes de importar</h2>
        <p className="mt-1 text-sm break-words text-muted-foreground">
          {preview.fileName} · cartão {preview.cardName} · {preview.rows.length}{" "}
          {preview.rows.length === 1 ? "linha lida" : "linhas lidas"}
        </p>
        <label className="mt-4 flex flex-col gap-2 text-sm sm:max-w-xs">
          <span className="font-medium">Fatura deste extrato</span>
          <select
            value={invoiceMonth}
            onChange={(event) => setInvoiceMonth(event.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          >
            {preview.invoiceOptions.map((option) => (
              <option key={option.month} value={option.month}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            Todas as linhas entram nesta fatura; as próximas parcelas, nas seguintes.
          </span>
        </label>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">Marcadas</dt>
            <dd className="text-sm font-semibold sm:text-base">{chosen.length}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Compras</dt>
            <dd>
              <MoneyText
                cents={charges}
                tone="expense"
                className="block truncate text-sm sm:text-base"
              />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Estornos</dt>
            <dd>
              <MoneyText
                cents={credits}
                tone="income"
                className="block truncate text-sm sm:text-base"
              />
            </dd>
          </div>
        </dl>
      </div>

      {preview.repeatedFileOn ? (
        <Notice>
          Este mesmo arquivo já foi importado neste cartão em{" "}
          {formatDate(preview.repeatedFileOn.slice(0, 10))}. As linhas já importadas vêm
          desmarcadas.
        </Notice>
      ) : null}
      {alreadyImported > 0 ? (
        <Notice>
          {alreadyImported === 1
            ? "1 linha já está no cartão e veio desmarcada."
            : `${alreadyImported} linhas já estão no cartão e vieram desmarcadas.`}
        </Notice>
      ) : null}
      {payments > 0 ? (
        <p className="rounded-xl border px-4 py-3 text-sm text-muted-foreground">
          {payments === 1
            ? "1 linha é pagamento da fatura e não será importada."
            : `${payments} linhas são pagamentos da fatura e não serão importadas.`}{" "}
          O pagamento é registrado na fatura, com a conta que pagou, para não contar duas vezes.
        </p>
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

      <ul aria-label="Linhas do extrato" className="overflow-hidden rounded-2xl border bg-card">
        {preview.rows.map((row, index) => {
          const edit = edits[index];
          if (!edit) return null;
          return (
            <CardPreviewItem
              key={`${row.line}-${index}`}
              index={index}
              row={row}
              edit={edit}
              categories={expenseCategories}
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
              ? "Importar 1 linha"
              : `Importar ${chosen.length} linhas`}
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

type CardPreviewItemProps = {
  index: number;
  row: CardPreviewRow;
  edit: RowEdit;
  categories: CategoryOption[];
  onChange: (index: number, change: Partial<RowEdit>) => void;
};

const CardPreviewItem = memo(function CardPreviewItem({
  index,
  row,
  edit,
  categories,
  onChange,
}: CardPreviewItemProps) {
  const id = `previa-cartao-${index}`;
  const canImport = importable(row);
  const linkOnly = ofKnownPurchase(row);
  const note = actionNote(row);
  const duplicate = row.duplicate;
  return (
    <li
      className={cn(
        "flex gap-3 border-b px-4 py-3 last:border-b-0",
        (!edit.selected || !canImport) && "opacity-60",
      )}
    >
      <input
        id={`${id}-marcar`}
        type="checkbox"
        checked={edit.selected && canImport}
        disabled={!canImport}
        onChange={(event) => onChange(index, { selected: event.target.checked })}
        aria-label={`Importar ${row.description} de ${formatDate(row.date)}`}
        className="mt-1 size-5 shrink-0 accent-[#16A36A]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {formatDate(row.date)} · {row.description}
          </span>
          <MoneyText
            cents={-row.chargeCents}
            tone={row.chargeCents > 0 ? "expense" : "income"}
            className="shrink-0 text-sm"
          />
        </div>
        {canImport && !linkOnly ? (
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
        ) : null}
        {note ? (
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Link2 className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {note}
          </p>
        ) : null}
        {duplicate ? (
          <p
            className={cn(
              "flex items-start gap-1.5 text-xs",
              duplicate.level === "possible" ? "text-expense" : "text-muted-foreground",
            )}
          >
            <CopyCheck className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {duplicate.level === "certain"
              ? "Já importada neste cartão."
              : duplicate.match.date
                ? `Parecida com "${duplicate.match.description}" em ${formatDate(duplicate.match.date)}. Confira.`
                : `Parecida com a compra parcelada "${duplicate.match.description}". Confira antes de importar.`}
          </p>
        ) : null}
      </div>
    </li>
  );
});
