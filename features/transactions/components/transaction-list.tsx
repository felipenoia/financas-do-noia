"use client";

import { ArrowLeftRight, CheckCheck, CreditCard, Trash2 } from "lucide-react";
import Link from "next/link";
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
import type {
  FlowListItem,
  TransactionFormOptions,
  TransactionListItem,
  TransferListItem,
} from "../queries";
import { EntryForm } from "./entry-form";

type TransactionListProps = {
  items: TransactionListItem[];
  options: TransactionFormOptions;
  today: string;
  /** Mostrado quando não há itens (fica aqui para a mensagem de exclusão não sumir). */
  empty: ReactNode;
  /**
   * Conta vista no extrato (página da conta). Com ela, transferências aparecem
   * como entrada ou saída dessa conta; sem ela, em cor neutra.
   */
  accountId?: string;
};

/** Itens que a lista edita: receitas, despesas e transferências. */
type EditableItem = FlowListItem | TransferListItem;

function isFlow(item: TransactionListItem): item is FlowListItem {
  return item.type === "income" || item.type === "expense";
}

/** Linha de apoio: categoria e conta, ou de onde para onde foi a transferência. */
function subtitle(item: TransactionListItem, accountId: string | undefined): string {
  if (isFlow(item)) return `${item.categoryName} · ${item.accountName}`;
  if (item.type === "invoice_payment") return `Fatura ${item.cardName} · ${item.accountName}`;
  if (accountId === item.accountId) return `Transferência para ${item.destinationAccountName}`;
  if (accountId === item.destinationAccountId) return `Transferência de ${item.accountName}`;
  return `Transferência · ${item.accountName} → ${item.destinationAccountName}`;
}

/** Valor com sinal e cor do ponto de vista da lista (ver accountId). */
function amountProps(
  item: TransactionListItem,
  accountId: string | undefined,
): { cents: number; tone: "income" | "expense" | "neutral" } {
  if (item.type === "invoice_payment") return { cents: -item.amountCents, tone: "expense" };
  if (item.type !== "transfer") {
    return item.type === "income"
      ? { cents: item.amountCents, tone: "income" }
      : { cents: -item.amountCents, tone: "expense" };
  }
  if (accountId === item.destinationAccountId) return { cents: item.amountCents, tone: "income" };
  if (accountId === item.accountId) return { cents: -item.amountCents, tone: "expense" };
  return { cents: item.amountCents, tone: "neutral" };
}

const weekdayFormatter = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });

function dayHeading(isoDate: string, today: string): string {
  if (isoDate === today) return `Hoje, ${formatDate(isoDate)}`;
  const weekday = weekdayFormatter.format(new Date(`${isoDate}T00:00:00Z`));
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatDate(isoDate)}`;
}

const rowClass =
  "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-secondary/60 focus-visible:bg-secondary/60";

/** Descrição, linha de apoio e valor de uma linha da lista. */
function RowText({ item, accountId }: { item: TransactionListItem; accountId?: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{item.description}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {subtitle(item, accountId)}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <MoneyText {...amountProps(item, accountId)} className="text-sm" />
        {isFlow(item) && item.status === "pending" ? (
          <span className="text-xs text-muted-foreground">
            {item.dueOn ? `Pendente · vence ${formatDate(item.dueOn)}` : "Pendente"}
          </span>
        ) : null}
      </span>
    </>
  );
}

/** Lista agrupada por dia; tocar numa linha abre a edição (seção 8). */
export function TransactionList({ items, options, today, empty, accountId }: TransactionListProps) {
  const [editing, setEditing] = useState<EditableItem | null>(null);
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

  function markAsPaid(item: FlowListItem) {
    startTransition(async () => {
      const result = await markAsPaidAction(item.id);
      setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
      if (result.ok) closeEditor();
    });
  }

  async function remove(item: EditableItem) {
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
                  {item.type === "invoice_payment" ? (
                    <Link
                      href={`/cartoes/${item.cardId}?fatura=${item.invoiceMonth}`}
                      className={rowClass}
                      aria-label={`Ver fatura: ${item.description}`}
                    >
                      <CreditCard
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <RowText item={item} accountId={accountId} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setEditing(item);
                      }}
                      className={rowClass}
                      aria-label={`Editar ${item.description}`}
                    >
                      {item.type === "transfer" ? (
                        <ArrowLeftRight
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.categoryColor }}
                          aria-hidden="true"
                        />
                      )}
                      <RowText item={item} accountId={accountId} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Sheet open={editing !== null} onOpenChange={(open) => !open && closeEditor()}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {editing?.type === "transfer" ? "Editar transferência" : "Editar movimentação"}
            </SheetTitle>
            <SheetDescription>
              {editing ? `Registrada em ${formatDate(editing.occurredOn)}.` : ""}
            </SheetDescription>
          </SheetHeader>
          {editing ? (
            <div className="flex flex-col gap-4 px-4 pb-6">
              {isFlow(editing) && editing.status === "pending" ? (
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
              <EntryForm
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
                title={
                  editing.type === "transfer"
                    ? "Excluir esta transferência?"
                    : "Excluir esta movimentação?"
                }
                description={
                  editing.type === "transfer"
                    ? `"${editing.description}" sai das duas contas (${editing.accountName} e ${editing.destinationAccountName}). Essa ação não pode ser desfeita.`
                    : `"${editing.description}" será excluída. Essa ação não pode ser desfeita.`
                }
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
