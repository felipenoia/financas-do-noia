import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MoneyText } from "@/components/shared/money-text";
import { Skeleton } from "@/components/ui/skeleton";
import { CardActions } from "@/features/cards/components/card-actions";
import { getCard, listPaymentAccounts } from "@/features/cards/queries";
import { cardIdSchema } from "@/features/cards/schemas";

export const metadata: Metadata = { title: "Cartão" };

type CardPageProps = { params: Promise<{ id: string }> };

// Detalhe do cartão (Fase 10): dados, ações e, em seguida, faturas e compras.
export default function CardPage({ params }: CardPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full max-w-3xl rounded-2xl" />}>
      <Card params={params} />
    </Suspense>
  );
}

async function Card({ params }: CardPageProps) {
  const { id } = await params;
  await connection();
  if (!cardIdSchema.safeParse(id).success) notFound();

  const [card, accounts] = await Promise.all([getCard(id), listPaymentAccounts()]);
  if (!card) notFound();

  return (
    <div className="grid max-w-3xl gap-6">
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
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Limite total</dt>
            <dd className="mt-1">
              <MoneyText cents={card.limitCents} />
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
    </div>
  );
}
