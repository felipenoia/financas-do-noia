"use client";

import { FileText, History } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormMessage } from "@/components/shared/form-message";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { removeKeptRowsAction, undoImportAction } from "../actions";
import type { ImportBatchItem } from "../queries";

/** Histórico de importações com desfazer (R6). */
export function ImportHistory({ batches }: { batches: ImportBatchItem[] }) {
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
    null,
  );

  async function undo(batch: ImportBatchItem) {
    const result = await undoImportAction(batch.id);
    setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
  }

  async function removeKept(batch: ImportBatchItem) {
    const result = await removeKeptRowsAction(batch.id);
    setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
  }

  return (
    <section aria-labelledby="historico-importacoes" className="flex flex-col gap-3">
      <h2 id="historico-importacoes" className="text-lg font-semibold">
        Histórico de importações
      </h2>
      <div aria-live="polite" className="empty:hidden">
        {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      </div>
      {batches.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nenhuma importação ainda"
          description="Cada arquivo importado aparece aqui, com a opção de desfazer."
        />
      ) : (
        <ul aria-label="Importações" className="overflow-hidden rounded-2xl border bg-card">
          {batches.map((batch) => (
            <li
              key={batch.id}
              className="flex flex-col gap-3 border-b px-4 py-3 last:border-b-0 sm:flex-row sm:items-center"
            >
              <span className="hidden size-9 shrink-0 place-items-center rounded-xl bg-secondary sm:grid">
                <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{batch.fileName}</p>
                <p className="text-xs text-muted-foreground">
                  {batch.target === "card" ? "Cartão " : ""}
                  {batch.accountName} · {batch.fileType.toUpperCase()} · importado em{" "}
                  {formatDate(batch.importedOn)}
                  {batch.periodStart && batch.periodEnd
                    ? ` · de ${formatDate(batch.periodStart)} a ${formatDate(batch.periodEnd)}`
                    : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {batch.undoneOn
                    ? `Desfeita em ${formatDate(batch.undoneOn)}: ${batch.rowsRemovedOnUndo} removidas${
                        batch.rowsKeptOnUndo > 0
                          ? `, ${batch.rowsKeptOnUndo} mantidas porque ${
                              batch.target === "card"
                                ? "você as alterou ou outro extrato as usa"
                                : "você as alterou"
                            }`
                          : ""
                      }.`
                    : `${batch.rowsImported} importadas${
                        batch.rowsSkipped > 0 ? `, ${batch.rowsSkipped} não importadas` : ""
                      }.`}
                </p>
              </div>
              {batch.undoneOn === null ? (
                <ConfirmDialog
                  trigger={
                    <Button variant="secondary" size="lg" className="h-10 shrink-0">
                      Desfazer
                    </Button>
                  }
                  title="Desfazer esta importação?"
                  description={`As movimentações de "${batch.fileName}" serão removidas. As que você alterou depois da importação ficam, e você pode removê-las em seguida.`}
                  confirmLabel="Desfazer"
                  pendingLabel="Desfazendo…"
                  onConfirm={() => undo(batch)}
                />
              ) : batch.rowsKeptOnUndo > 0 ? (
                <ConfirmDialog
                  trigger={
                    <Button variant="destructive" size="lg" className="h-10 shrink-0">
                      Remover as {batch.rowsKeptOnUndo} mantidas
                    </Button>
                  }
                  title="Remover também as mantidas?"
                  description={`${batch.rowsKeptOnUndo} movimentações que você alterou depois da importação serão excluídas. Essa ação não pode ser desfeita.`}
                  confirmLabel="Remover"
                  pendingLabel="Removendo…"
                  onConfirm={() => removeKept(batch)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
