import { LayoutDashboard } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { PeriodNav } from "@/components/shared/period-nav";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { BillsList } from "@/features/dashboard/components/bills-list";
import { CategoryBreakdown } from "@/features/dashboard/components/category-breakdown";
import { IncomeExpenseChart } from "@/features/dashboard/components/income-expense-chart";
import { RecentTransactions } from "@/features/dashboard/components/recent-transactions";
import { SummaryCards } from "@/features/dashboard/components/summary-cards";
import { CHART_MONTHS, getDashboardData } from "@/features/dashboard/queries";
import { expensesByCategory, monthlySeries, monthTotals } from "@/features/dashboard/summary";
import {
  addMonths,
  currentMonthKey,
  formatMonthLong,
  monthsEndingAt,
  parseMonthKey,
  type MonthKey,
} from "@/lib/dates";

export const metadata: Metadata = { title: navItems.dashboard.label };

type DashboardPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function DashboardPage({ searchParams }: DashboardPageProps) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: DashboardPageProps) {
  const { mes } = await searchParams;
  // "Hoje" e o mês atual dependem da hora da requisição: nunca pré-renderizar.
  await connection();
  const currentMonth = currentMonthKey();
  // Mês inválido na URL volta ao mês atual em vez de quebrar a página.
  const month: MonthKey = parseMonthKey(mes) ?? currentMonth;
  const previousMonth = addMonths(month, -1);

  const data = await getDashboardData(month);

  const header = (
    <PageHeader
      title={navItems.dashboard.label}
      description="Visão geral do seu dinheiro no mês."
      actions={<PeriodNav month={month} currentMonth={currentMonth} basePath="/painel" />}
    />
  );

  const hasAnyData =
    data.balance.accountCount > 0 ||
    data.summaryRows.length > 0 ||
    data.recent.length > 0 ||
    data.payables.count > 0 ||
    data.receivables.count > 0;

  if (!hasAnyData) {
    return (
      <>
        {header}
        <EmptyState
          icon={LayoutDashboard}
          title="Seu painel está pronto"
          description="Assim que você cadastrar suas contas e registrar receitas e despesas, o saldo, os totais do mês, os gráficos e as contas a pagar aparecem aqui."
        />
      </>
    );
  }

  const current = monthTotals(data.summaryRows, month);
  const previous = monthTotals(data.summaryRows, previousMonth);
  const series = monthlySeries(data.summaryRows, monthsEndingAt(month, CHART_MONTHS));
  const hasSeriesData = series.some((point) => point.incomeCents > 0 || point.expenseCents > 0);
  const slices = expensesByCategory(data.summaryRows, month, data.categories);
  const monthName = formatMonthLong(month);

  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <SummaryCards
          balance={data.balance}
          current={current}
          previous={previous}
          previousMonth={previousMonth}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <SectionCard
              title="Receitas x despesas"
              description={`Últimos ${CHART_MONTHS} meses, incluindo pendentes.`}
            >
              {hasSeriesData ? (
                <IncomeExpenseChart data={series} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhuma receita ou despesa nos últimos {CHART_MONTHS} meses.
                </p>
              )}
            </SectionCard>
          </div>
          <div className="lg:col-span-2">
            <SectionCard title="Despesas por categoria" description={`Em ${monthName}.`}>
              {slices.length > 0 ? (
                <CategoryBreakdown slices={slices} />
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma despesa em {monthName}.</p>
              )}
            </SectionCard>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <SectionCard title="Últimas movimentações" description={`Em ${monthName}.`}>
              {data.recent.length > 0 ? (
                <RecentTransactions items={data.recent} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhuma movimentação em {monthName}.
                </p>
              )}
            </SectionCard>
          </div>
          <div className="flex flex-col gap-6 lg:col-span-2">
            <BillsList
              title="Contas a pagar"
              emptyText={`Nenhuma despesa pendente até o fim de ${monthName}.`}
              bills={data.payables}
              tone="expense"
            />
            <BillsList
              title="Contas a receber"
              emptyText={`Nenhuma receita pendente até o fim de ${monthName}.`}
              bills={data.receivables}
              tone="income"
            />
          </div>
        </div>
      </div>
    </>
  );
}

/** Esqueleto no formato do painel enquanto os dados carregam. */
function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando painel">
      <Skeleton className="mb-2 h-8 w-40" />
      <Skeleton className="mb-8 h-4 w-64" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Skeleton className="h-80 rounded-2xl lg:col-span-3" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
      </div>
    </div>
  );
}
