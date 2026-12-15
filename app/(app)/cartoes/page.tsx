import { Archive, ChevronRight, CreditCard } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { CardForm } from "@/features/cards/components/card-form";
import { listCards, listPaymentAccounts, type CardRow } from "@/features/cards/queries";

export const metadata: Metadata = { title: navItems.cards.label };

// Cartões de crédito (Fase 10): lista de cartões e cadastro de um novo.
export default function CardsPage() {
  return (
    <>
      <PageHeader
        title={navItems.cards.label}
        description="Cartões de crédito, compras parceladas e faturas."
      />
      <div className="grid max-w-3xl gap-6">
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-2xl" />}>
          <CardsOverview />
        </Suspense>
      </div>
    </>
  );
}

async function CardsOverview() {
  const [cards, accounts] = await Promise.all([listCards(), listPaymentAccounts()]);
  const active = cards.filter((card) => !card.archived);
  const archived = cards.filter((card) => card.archived);

  return (
    <div className="flex flex-col gap-6">
      {active.length === 0 ? (
        <section className="flex items-start gap-3 rounded-2xl border border-dashed bg-card/40 p-5">
          <CreditCard className="mt-0.5 size-5 shrink-0 text-income" aria-hidden="true" />
          <div>
            <h2 className="font-semibold">Cadastre um cartão</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Com o cartão cadastrado, você registra compras à vista ou parceladas e acompanha cada
              fatura. Não pedimos nem guardamos o número do cartão.
            </p>
          </div>
        </section>
      ) : (
        <CardList label="Seus cartões" cards={active} />
      )}

      {archived.length > 0 ? (
        <details className="group rounded-2xl border bg-card/40">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Archive className="size-4" aria-hidden="true" />
            Arquivados ({archived.length})
            <ChevronRight
              className="ml-auto size-4 transition-transform group-open:rotate-90"
              aria-hidden="true"
            />
          </summary>
          <div className="px-2 pb-2">
            <CardList label="Cartões arquivados" cards={archived} />
          </div>
        </details>
      ) : null}

      <SectionCard
        title="Novo cartão"
        description="Informe o limite e os dias de fechamento e vencimento que aparecem na sua fatura."
      >
        <CardForm accounts={accounts} />
      </SectionCard>
    </div>
  );
}

function CardList({ label, cards }: { label: string; cards: CardRow[] }) {
  return (
    <ul aria-label={label} className="overflow-hidden rounded-2xl border bg-card">
      {cards.map((card) => (
        <li key={card.id} className="border-b last:border-b-0">
          <Link
            href={`/cartoes/${card.id}`}
            className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-secondary/60 focus-visible:bg-secondary/60"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary">
              <CreditCard className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{card.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {[card.brand, `fecha dia ${card.closingDay}`, `vence dia ${card.dueDay}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <MoneyText cents={card.limitCents} className="text-sm" />
              <span className="text-xs text-muted-foreground">limite total</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
