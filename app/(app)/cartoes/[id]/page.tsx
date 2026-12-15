import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MoneyText } from "@/components/shared/money-text";
import { Skeleton } from "@/components/ui/skeleton";
import { CardActions } from "@/features/cards/components/card-actions";
import { InvoiceSection } from "@/features/cards/components/invoice-section";
import { virtualInvoice } from "@/features/cards/invoices";
import {
  currentInvoiceMonth,
  defaultInvoiceDates,
  getCard,
  getCardLimit,
  listExpenseCategories,
  listInvoiceLines,
  listInvoicePayments,
  listInvoices,
  listPaymentAccounts,
  listPurchasesByIds,
} from "@/features/cards/queries";
import { cardIdSchema } from "@/features/cards/schemas";
import { parseMonthKey, todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Cartão" };

type CardPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Detalhe do cartão (Fase 10): dados, limite, ações e a fatura do mês escolhido.
export default function CardPage({ params, searchParams }: CardPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full max-w-3xl rounded-2xl" />}>
      <Card params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Card({ params, searchParams }: CardPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  await connection();
  if (!cardIdSchema.safeParse(id).success) notFound();

  const [card, accounts, categories, limit, invoices] = await Promise.all([
    getCard(id),
    listPaymentAccounts(),
    listExpenseCategories(),
    getCardLimit(id),
    listInvoices(id),
  ]);
  if (!card) notFound();

  // Fatura exibida: a da URL (?fatura=AAAA-MM) ou a que recebe uma compra feita hoje.
  const today = todayIso();
  const month = parseMonthKey(query.fatura) ?? (await currentInvoiceMonth(card.id, today));
  const stored = invoices.find((invoice) => invoice.referenceMonth === month);
  const invoice =
    stored ?? virtualInvoice(invoices, month, await defaultInvoiceDates(card, month), today);
  const [lines, payments] = invoice.id
    ? await Promise.all([listInvoiceLines(invoice.id), listInvoicePayments(invoice.id)])
    : [[], []];
  const purchaseIds = [
    ...new Set(lines.flatMap((line) => (line.purchaseId ? [line.purchaseId] : []))),
  ];
  const purchases = await listPurchasesByIds(purchaseIds, today);

  return (
    <div className="grid max-w-3xl grid-cols-1 gap-6">
      <Link
        href="/cartoes"
        className="flex w-max items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Cartões
      </Link>

      <section aria-label="Resumo do cartão" className="rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{card.name}</h1>
          {card.archived ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
              Arquivado
            </span>
          ) : null}
        </div>
        {card.brand ? <p className="mt-1 text-sm text-muted-foreground">{card.brand}</p> : null}
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Limite total</dt>
            <dd className="mt-1">
              <MoneyText cents={card.limitCents} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Limite usado</dt>
            <dd className="mt-1" data-testid="limite-usado">
              <MoneyText cents={limit?.usedCents ?? 0} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Limite disponível</dt>
            <dd className="mt-1" data-testid="limite-disponivel">
              <MoneyText
                cents={limit?.availableCents ?? card.limitCents}
                tone={(limit?.availableCents ?? card.limitCents) < 0 ? "expense" : "income"}
              />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Fechamento</dt>
            <dd className="mt-1 font-medium">Dia {card.closingDay}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Vencimento</dt>
            <dd className="mt-1 font-medium">Dia {card.dueDay}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Paga com</dt>
            <dd className="mt-1 truncate font-medium">
              {card.paymentAccountName ?? "Escolher na hora"}
            </dd>
          </div>
        </dl>
        <div className="mt-6">
          <CardActions card={card} accounts={accounts} />
        </div>
      </section>

      <InvoiceSection
        card={card}
        invoice={invoice}
        closed={invoice.closingDate <= today}
        lines={lines}
        payments={payments}
        purchases={purchases}
        categories={categories}
        accounts={accounts}
      />
    </div>
  );
}
