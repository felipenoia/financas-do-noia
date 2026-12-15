import { ChevronLeft, ChevronRight, FileUp, Plus } from "lucide-react";
import Link from "next/link";
import { MoneyText } from "@/components/shared/money-text";
import { SheetButton } from "@/components/shared/sheet-button";
import { buttonVariants } from "@/components/ui/button";
import {
  addMonths,
  capitalizeFirst,
  formatDate,
  formatMonthLong,
  type MonthKey,
} from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  cancelPurchaseAction,
  deleteCardEntryAction,
  deleteInvoicePaymentAction,
  deletePurchaseAction,
} from "../purchase-actions";
import { INVOICE_STATUS_LABELS, installmentLabel, type InvoiceSummary } from "../invoices";
import type {
  CardRow,
  ExpenseCategory,
  InvoiceLine,
  InvoicePayment,
  PaymentAccount,
  PurchaseWithLock,
} from "../queries";
import { CARD_ENTRY_LABELS } from "../schemas";
import { CardEntryForm } from "./card-entry-form";
import { InvoiceDatesForm } from "./invoice-dates-form";
import { LineSheet } from "@/components/shared/line-sheet";
import { PaymentForm } from "./payment-form";
import { PurchaseForm } from "./purchase-form";

type InvoiceSectionProps = {
  card: CardRow;
  invoice: InvoiceSummary;
  closed: boolean;
  lines: InvoiceLine[];
  payments: InvoicePayment[];
  purchases: Map<string, PurchaseWithLock>;
  categories: ExpenseCategory[];
  accounts: PaymentAccount[];
};

const STATUS_TONES: Record<InvoiceSummary["status"], string> = {
  open: "bg-secondary text-foreground",
  closed: "bg-secondary text-foreground",
  partially_paid: "bg-secondary text-foreground",
  paid: "bg-income/15 text-income",
  overdue: "bg-expense/15 text-expense",
  carried: "bg-expense/15 text-expense",
};

function lineKindLabel(line: InvoiceLine): string {
  if (line.kind === "installment") return "Compra";
  if (line.kind === "adjustment") {
    return line.direction === "credit"
      ? CARD_ENTRY_LABELS.adjustment_credit
      : CARD_ENTRY_LABELS.adjustment_debit;
  }
  return CARD_ENTRY_LABELS[line.kind];
}

/** A fatura de um mês: números (F1), lançamentos e pagamentos. */
export function InvoiceSection({
  card,
  invoice,
  closed,
  lines,
  payments,
  purchases,
  categories,
  accounts,
}: InvoiceSectionProps) {
  const month = invoice.referenceMonth;
  const href = (target: MonthKey) => `/cartoes/${card.id}?fatura=${target}`;
  const iconButton = cn(buttonVariants({ variant: "outline", size: "icon-lg" }), "rounded-xl");
  const title = `Fatura de ${formatMonthLong(month)}`;

  return (
    <section aria-label="Fatura" className="rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Faturas" className="flex items-center gap-2">
          <Link
            href={href(addMonths(month, -1))}
            className={iconButton}
            aria-label={`Fatura anterior: ${formatMonthLong(addMonths(month, -1))}`}
          >
            <ChevronLeft aria-hidden="true" />
          </Link>
          <h2 className="min-w-48 text-center text-base font-semibold" data-testid="fatura-atual">
            {capitalizeFirst(title)}
          </h2>
          <Link
            href={href(addMonths(month, 1))}
            className={iconButton}
            aria-label={`Próxima fatura: ${formatMonthLong(addMonths(month, 1))}`}
          >
            <ChevronRight aria-hidden="true" />
          </Link>
        </nav>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-medium",
            STATUS_TONES[invoice.status],
          )}
          data-testid="situacao-fatura"
        >
          {INVOICE_STATUS_LABELS[invoice.status]}
        </span>
      </div>

      <p className="mt-3 text-sm text-muted-foreground">
        Fecha em {formatDate(invoice.closingDate)} · vence em {formatDate(invoice.dueDate)}
      </p>

      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Saldo anterior</dt>
          <dd className="mt-1">
            <MoneyText cents={invoice.previousBalanceCents} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Lançamentos</dt>
          <dd className="mt-1">
            <MoneyText cents={invoice.chargesCents} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Pagamentos</dt>
          <dd className="mt-1">
            <MoneyText cents={invoice.paymentsCents} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Em aberto</dt>
          <dd className="mt-1">
            <MoneyText
              cents={invoice.openCents}
              tone={invoice.openCents > 0 ? "expense" : "neutral"}
            />
          </dd>
        </div>
      </dl>
      {invoice.previousBalanceCents < 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Saldo anterior negativo: crédito de {formatCents(-invoice.previousBalanceCents)} da fatura
          anterior.
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        {!card.archived ? (
          <>
            <SheetButton
              variant="default"
              label={
                <>
                  <Plus aria-hidden="true" />
                  Nova compra
                </>
              }
              title="Nova compra"
              description={`No cartão ${card.name}. A fatura é escolhida pela data da compra.`}
            >
              <PurchaseForm cardId={card.id} categories={categories} />
            </SheetButton>
            <SheetButton
              label="Estorno, tarifa ou juros"
              title="Outro lançamento"
              description="Estorno, tarifa, juros ou ajuste que aparece na fatura do banco."
            >
              <CardEntryForm cardId={card.id} categories={categories} />
            </SheetButton>
            <Link
              href={`/importar?destino=card:${card.id}`}
              className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "h-10")}
            >
              <FileUp aria-hidden="true" />
              Importar fatura
            </Link>
          </>
        ) : null}
        {invoice.id && invoice.openCents > 0 ? (
          <SheetButton
            label="Pagar fatura"
            title="Pagar fatura"
            description={`${capitalizeFirst(title)} do cartão ${card.name}.`}
          >
            <PaymentForm
              invoiceId={invoice.id}
              openCents={invoice.openCents}
              accounts={accounts}
              defaultAccountId={card.paymentAccountId}
            />
          </SheetButton>
        ) : null}
        {invoice.id && !closed ? (
          <SheetButton
            variant="ghost"
            label="Corrigir datas"
            title="Datas da fatura"
            description="Use quando o banco mudar o fechamento ou o vencimento desta fatura."
          >
            <InvoiceDatesForm
              invoiceId={invoice.id}
              closingDate={invoice.closingDate}
              dueDate={invoice.dueDate}
            />
          </SheetButton>
        ) : null}
      </div>

      <h3 className="mt-8 mb-2 text-sm font-semibold">Lançamentos</h3>
      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum lançamento nesta fatura.</p>
      ) : (
        <ul
          aria-label="Lançamentos da fatura"
          className="-mx-4 divide-y border-y md:mx-0 md:rounded-xl md:border"
        >
          {lines.map((line) => (
            <li key={line.id}>
              <InvoiceLineItem
                line={line}
                card={card}
                closed={closed}
                purchase={line.purchaseId ? purchases.get(line.purchaseId) : undefined}
                categories={categories}
              />
            </li>
          ))}
        </ul>
      )}

      {payments.length > 0 ? (
        <>
          <h3 className="mt-8 mb-2 text-sm font-semibold">Pagamentos</h3>
          <ul
            aria-label="Pagamentos da fatura"
            className="-mx-4 divide-y border-y md:mx-0 md:rounded-xl md:border"
          >
            {payments.map((payment) => (
              <li key={payment.id}>
                <LineSheet
                  label={`Pagamento de ${formatCents(payment.amountCents)} em ${formatDate(payment.paidOn)}`}
                  title="Pagamento de fatura"
                  description={`Pago pela conta ${payment.accountName} em ${formatDate(payment.paidOn)}. Excluir devolve o valor em aberto à fatura.`}
                  actions={[
                    {
                      label: "Excluir pagamento",
                      pendingLabel: "Excluindo…",
                      confirmTitle: "Excluir este pagamento?",
                      confirmDescription: `O pagamento de ${formatCents(payment.amountCents)} será excluído, e o saldo da conta ${payment.accountName} volta a ter esse valor.`,
                      run: deleteInvoicePaymentAction.bind(null, payment.id),
                    },
                  ]}
                  row={
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">Pagamento</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {formatDate(payment.paidOn)} · {payment.accountName}
                        </span>
                      </span>
                      <MoneyText cents={payment.amountCents} tone="income" className="text-sm" />
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function InvoiceLineItem({
  line,
  card,
  closed,
  purchase,
  categories,
}: {
  line: InvoiceLine;
  card: CardRow;
  closed: boolean;
  purchase: PurchaseWithLock | undefined;
  categories: ExpenseCategory[];
}) {
  const parcel = installmentLabel(line.installmentNumber, line.installmentCount);
  const kind = lineKindLabel(line);
  const row = (
    <>
      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: line.categoryColor ?? "#A7B4AB" }}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {line.description}
          {parcel ? <span className="ml-1.5 text-muted-foreground">{parcel}</span> : null}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {[formatDate(line.postedOn), line.kind === "installment" ? null : kind, line.categoryName]
            .filter(Boolean)
            .join(" · ")}
          {line.purchaseCancelled ? " · compra cancelada" : ""}
        </span>
      </span>
      <MoneyText
        cents={line.signedCents}
        tone={line.signedCents < 0 ? "income" : "expense"}
        className="text-sm"
      />
    </>
  );
  const label = `${line.description}${parcel ? ` ${parcel}` : ""}, ${formatCents(line.signedCents)}`;

  if (line.kind === "installment" && purchase) {
    const active = !purchase.cancelled;
    return (
      <LineSheet
        row={row}
        label={label}
        title={active ? "Editar compra" : "Compra cancelada"}
        description={
          purchase.installmentCount > 1
            ? `${formatCents(purchase.totalCents)} em ${purchase.installmentCount}x, comprada em ${formatDate(purchase.purchaseDate)}. As mudanças valem para todas as parcelas.`
            : `${formatCents(purchase.totalCents)} à vista, comprada em ${formatDate(purchase.purchaseDate)}.`
        }
        actions={
          active
            ? [
                ...(purchase.locked
                  ? []
                  : [
                      {
                        label: "Excluir compra",
                        pendingLabel: "Excluindo…",
                        confirmTitle: "Excluir esta compra?",
                        confirmDescription:
                          "A compra e todas as parcelas saem das faturas. Use para compras lançadas por engano.",
                        run: deletePurchaseAction.bind(null, purchase.id),
                      },
                    ]),
                {
                  label: "Cancelar compra",
                  pendingLabel: "Cancelando…",
                  confirmTitle: "Cancelar esta compra?",
                  confirmDescription:
                    "Parcelas em faturas abertas saem. As de faturas fechadas ficam, porque já foram cobradas; registre o estorno quando aparecer no extrato.",
                  run: cancelPurchaseAction.bind(null, purchase.id),
                },
              ]
            : []
        }
      >
        {active ? (
          <PurchaseForm
            cardId={card.id}
            categories={categories}
            initial={purchase}
            valuesLocked={purchase.locked}
          />
        ) : null}
      </LineSheet>
    );
  }

  return (
    <LineSheet
      row={row}
      label={label}
      title={`Editar ${kind.toLowerCase()}`}
      description={
        closed
          ? "Fatura fechada: só descrição, categoria e observações mudam."
          : "Mudar a data pode levar o lançamento para outra fatura."
      }
      actions={
        closed
          ? []
          : [
              {
                label: "Excluir lançamento",
                pendingLabel: "Excluindo…",
                confirmTitle: "Excluir este lançamento?",
                confirmDescription: `${kind} de ${formatCents(line.amountCents)} será excluído da fatura.`,
                run: deleteCardEntryAction.bind(null, line.id),
              },
            ]
      }
    >
      <CardEntryForm cardId={card.id} categories={categories} initial={line} />
    </LineSheet>
  );
}
