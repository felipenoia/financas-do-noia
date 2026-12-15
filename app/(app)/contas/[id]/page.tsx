import { ArrowLeft, ArrowLeftRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { MoneyText } from "@/components/shared/money-text";
import { PeriodNav } from "@/components/shared/period-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountActions } from "@/features/accounts/components/account-actions";
import { getAccount } from "@/features/accounts/queries";
import { ACCOUNT_TYPE_LABELS, accountIdSchema } from "@/features/accounts/schemas";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import {
  getTransactionFormOptions,
  LIST_FETCH_LIMIT,
  listTransactions,
} from "@/features/transactions/queries";
import { currentMonthKey, formatDate, formatMonthLong, parseMonthKey, todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Conta" };

type AccountPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Detalhe da conta (Fase 7): saldo atual, dados da conta, ações e o extrato
// do mês, com transferências como entrada ou saída desta conta.
export default function AccountPage({ params, searchParams }: AccountPageProps) {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <Account params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Account({ params, searchParams }: AccountPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // O mês atual depende da hora da requisição: nunca pré-renderizar.
  await connection();
  if (!accountIdSchema.safeParse(id).success) notFound();

  const account = await getAccount(id);
  if (!account) notFound();

  const currentMonth = currentMonthKey();
  const rawMonth = Array.isArray(query.mes) ? query.mes[0] : query.mes;
  const month = parseMonthKey(rawMonth) ?? currentMonth;
  const [options, list] = await Promise.all([
    getTransactionFormOptions(),
    listTransactions({
      month,
      accountId: account.id,
      type: null,
      categoryId: null,
      status: null,
      search: null,
    }),
  ]);
  const monthName = formatMonthLong(month);

  return (
    <>
      <Link
        href="/contas"
        className="mb-4 inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Contas
      </Link>

      <section aria-label="Resumo da conta" className="mb-6 rounded-2xl border bg-card p-5 md:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight md:text-3xl">
              {account.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[account.bankName, ACCOUNT_TYPE_LABELS[account.type]].filter(Boolean).join(" · ")}
              {account.archived ? " · Arquivada" : ""}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-sm text-muted-foreground">Saldo atual</p>
            <MoneyText
              cents={account.balanceCents}
              tone="auto"
              className="block text-3xl tracking-tight"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Saldo inicial de <MoneyText cents={account.initialBalanceCents} className="text-xs" />{" "}
              em {formatDate(account.initialBalanceDate)}
            </p>
          </div>
        </div>
        <div className="mt-5">
          <AccountActions account={account} />
        </div>
      </section>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Extrato</h2>
        <PeriodNav month={month} currentMonth={currentMonth} basePath={`/contas/${account.id}`} />
      </div>
      {list.truncated ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Mostrando as {LIST_FETCH_LIMIT} movimentações mais recentes do mês.
        </p>
      ) : null}
      <TransactionList
        items={list.items}
        options={options}
        today={todayIso()}
        accountId={account.id}
        empty={
          <EmptyState
            icon={ArrowLeftRight}
            title={`Nenhuma movimentação em ${monthName}`}
            description="Receitas, despesas e transferências desta conta aparecem aqui, agrupadas por dia."
          />
        }
      />
    </>
  );
}

function AccountSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando conta">
      <Skeleton className="mb-4 h-4 w-20" />
      <Skeleton className="mb-6 h-44 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
