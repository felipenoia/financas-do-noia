import { ArrowLeftRight, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { EmptyState } from "@/components/shared/empty-state";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { PeriodNav } from "@/components/shared/period-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { TransactionFiltersForm } from "@/features/transactions/components/transaction-filters";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import {
  filtersToParams,
  hasActiveFilters,
  parseTransactionFilters,
} from "@/features/transactions/filters";
import {
  getTransactionFormOptions,
  LIST_FETCH_LIMIT,
  listTransactions,
} from "@/features/transactions/queries";
import { currentMonthKey, formatMonthLong, todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: navItems.transactions.label };

type TransactionsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function TransactionsPage({ searchParams }: TransactionsPageProps) {
  return (
    <Suspense fallback={<TransactionsSkeleton />}>
      <Transactions searchParams={searchParams} />
    </Suspense>
  );
}

async function Transactions({ searchParams }: TransactionsPageProps) {
  const params = await searchParams;
  // O mês atual depende da hora da requisição: nunca pré-renderizar.
  await connection();
  const currentMonth = currentMonthKey();
  const filters = parseTransactionFilters(params, currentMonth);

  const [options, list] = await Promise.all([
    getTransactionFormOptions(),
    listTransactions(filters),
  ]);
  const monthName = formatMonthLong(filters.month);
  const filtered = hasActiveFilters(filters);

  return (
    <>
      <PageHeader
        title={navItems.transactions.label}
        description="Receitas, despesas e transferências, mês a mês."
        actions={
          <PeriodNav
            month={filters.month}
            currentMonth={currentMonth}
            basePath="/movimentacoes"
            params={filtersToParams(filters)}
          />
        }
      />

      <TransactionFiltersForm filters={filters} options={options} currentMonth={currentMonth} />

      {list.items.length > 0 ? (
        <>
          {/* Transferências não são receita nem despesa: sem totais para elas. */}
          {filters.type === "transfer" ? null : (
            <section
              aria-label="Totais do filtro"
              className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border bg-card p-4 text-center"
            >
              <Total label="Receitas" cents={list.incomeCents} tone="income" />
              <Total label="Despesas" cents={list.expenseCents} tone="expense" />
              <Total label="Resultado" cents={list.incomeCents - list.expenseCents} tone="auto" />
            </section>
          )}
          {list.truncated ? (
            <p className="mb-4 text-sm text-muted-foreground">
              Mostrando as {LIST_FETCH_LIMIT} movimentações mais recentes do mês. Use os filtros
              para ver as demais.
            </p>
          ) : null}
        </>
      ) : null}
      <TransactionList
        items={list.items}
        options={options}
        today={todayIso()}
        empty={
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="Nada encontrado"
              description={`Nenhuma movimentação de ${monthName} corresponde aos filtros.`}
            />
          ) : (
            <EmptyState
              icon={ArrowLeftRight}
              title={`Nenhuma movimentação em ${monthName}`}
              description="Registre receitas e despesas pelo botão Novo lançamento (ou pelo + no celular). Elas aparecem aqui, agrupadas por dia."
            />
          )
        }
      />
    </>
  );
}

function Total({
  label,
  cents,
  tone,
}: {
  label: string;
  cents: number;
  tone: "income" | "expense" | "auto";
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <MoneyText cents={cents} tone={tone} className="block truncate text-sm sm:text-base" />
    </div>
  );
}

function TransactionsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando movimentações">
      <Skeleton className="mb-2 h-8 w-48" />
      <Skeleton className="mb-8 h-4 w-64" />
      <Skeleton className="mb-6 h-11 w-full rounded-lg" />
      <Skeleton className="mb-6 h-20 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
