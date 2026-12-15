"use client";

import { CheckCheck, Trash2 } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormMessage } from "@/components/shared/form-message";
import { MoneyText } from "@/components/shared/money-text";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDate } from "@/lib/dates";
import { deleteTransactionAction, markAsPaidAction } from "../actions";
import type { TransactionFormOptions, TransactionListItem } from "../queries";
import { TransactionForm } from "./transaction-form";

type TransactionListProps = {
  items: TransactionListItem[];
  options: TransactionFormOptions;
  today: string;
  /** Mostrado quando não há itens (fica aqui para a mensagem de exclusão não sumir). */
  empty: ReactNode;
};

const weekdayFormatter = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });

function dayHeading(isoDate: string, today: string): string {
  if (isoDate === today) return `Hoje, ${formatDate(isoDate)}`;
  const weekday = weekdayFormatter.format(new Date(`${isoDate}T00:00:00Z`));
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatDate(isoDate)}`;
}

/** Lista agrupada por dia; tocar numa linha abre a edição (seção 8). */
export function TransactionList({ items, options, today, empty }: TransactionListProps) {
  const [editing, setEditing] = useState<TransactionListItem | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const groups = new Map<string, TransactionListItem[]>();
  for (const item of items) {
    const group = groups.get(item.occurredOn);
    if (group) group.push(item);
    else groups.set(item.occurredOn, [item]);
  }

  function closeEditor() {
    setEditing(null);
  }

  function markAsPaid(item: TransactionListItem) {
    startTransition(async () => {
      const result = await markAsPaidAction(item.id);
      setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
      if (result.ok) closeEditor();
    });
  }

  async function remove(item: TransactionListItem) {
    const result = await deleteTransactionAction(item.id);
    setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
    if (result.ok) closeEditor();
  }

  return (
    <>
      <div aria-live="polite" className="empty:hidden">
        {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      </div>

      {items.length === 0 ? empty : null}
      <div className="flex flex-col gap-6">
        {[...groups.entries()].map(([day, dayItems]) => (
          <section key={day} aria-label={dayHeading(day, today)}>
            <h2 className="mb-2 text-xs font-medium text-muted-foreground">
              {dayHeading(day, today)}
            </h2>
            <ul className="overflow-hidden rounded-2xl border bg-card">
              {dayItems.map((item) => (
                <li key={item.id} className="border-b last:border-b-0">
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setEditing(item);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-secondary/60 focus-visible:bg-secondary/60"
                    aria-label={`Editar ${item.description}`}
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.categoryColor }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.description}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.categoryName} · {item.accountName}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <MoneyText
                        cents={item.type === "expense" ? -item.amountCents : item.amountCents}
                        tone={item.type === "expense" ? "expense" : "income"}
                        className="text-sm"
                      />
                      {item.status === "pending" ? (
                        <span className="text-xs text-muted-foreground">
                          {item.dueOn ? `Pendente · vence ${formatDate(item.dueOn)}` : "Pendente"}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Sheet open={editing !== null} onOpenChange={(open) => !open && closeEditor()}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Editar movimentação</SheetTitle>
            <SheetDescription>
              {editing ? `Registrada em ${formatDate(editing.occurredOn)}.` : ""}
            </SheetDescription>
          </SheetHeader>
          {editing ? (
            <div className="flex flex-col gap-4 px-4 pb-6">
              {editing.status === "pending" ? (
                <Button
                  variant="secondary"
                  size="lg"
                  className="h-11"
                  disabled={isPending}
                  onClick={() => markAsPaid(editing)}
                >
                  <CheckCheck aria-hidden="true" />
                  {editing.type === "expense"
                    ? "Marcar como paga hoje"
                    : "Marcar como recebida hoje"}
                </Button>
              ) : null}
              <TransactionForm
                key={editing.id}
                options={options}
                initial={editing}
                onSaved={() => {
                  setFeedback({ tone: "success", text: "Alterações salvas." });
                  closeEditor();
                }}
              />
              <ConfirmDialog
                trigger={
                  <Button variant="destructive" size="lg" className="h-11">
                    <Trash2 aria-hidden="true" />
                    Excluir
                  </Button>
                }
                title="Excluir esta movimentação?"
                description={`"${editing.description}" será excluída. Essa ação não pode ser desfeita.`}
                confirmLabel="Excluir"
                pendingLabel="Excluindo…"
                onConfirm={() => remove(editing)}
              />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
