import { ChartColumn, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { periodTotals, totalsByCategory } from "@/features/dashboard/summary";
import { compareByCategory } from "@/features/reports/compare";
import { CategoryReport } from "@/features/reports/components/category-report";
import { ComparisonReport } from "@/features/reports/components/comparison-report";
import { EvolutionReport } from "@/features/reports/components/evolution-report";
import { MonthlyReport } from "@/features/reports/components/monthly-report";
import { ReportFiltersForm } from "@/features/reports/components/report-filters";
import { ReportTabs } from "@/features/reports/components/report-tabs";
import {
  availableYears,
  compareOptions,
  evolutionMonths,
  parseReportFilters,
  periodLabel,
  periodMonths,
  yearMonths,
  type ReportFilters,
} from "@/features/reports/filters";
import {
  getBalanceHistory,
  getReportOptions,
  getSummaryRows,
  type ReportOptions,
} from "@/features/reports/queries";
import { currentMonthKey, type MonthKey } from "@/lib/dates";

export const metadata: Metadata = { title: navItems.reports.label };

type ReportsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function ReportsPage({ searchParams }: ReportsPageProps) {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

const header = (
  <PageHeader
    title={navItems.reports.label}
    description="Análises por período, categoria e conta."
  />
);

async function Reports({ searchParams }: ReportsPageProps) {
  const params = await searchParams;
  // O mês atual depende da hora da requisição: nunca pré-renderizar.
  await connection();
  const currentMonth = currentMonthKey();
  const filters = parseReportFilters(params, currentMonth);
  const options = await getReportOptions();

  if (options.accounts.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={ChartColumn}
          title="Seus relatórios aparecem aqui"
          description="Cadastre uma conta e registre receitas e despesas para ver relatórios por mês, por categoria, a evolução do saldo e a comparação entre períodos."
          action={
            <Link href="/contas" className={buttonVariants({ size: "lg" })}>
              Cadastrar conta
            </Link>
          }
        />
      </>
    );
  }

  const years = availableYears(
    options.firstYear,
    options.lastYear,
    Number(currentMonth.slice(0, 4)),
  );

  return (
    <>
      {header}
      <ReportFiltersForm filters={filters} options={options} years={years} />
      <ReportTabs filters={filters} />
      <ReportBody filters={filters} options={options} years={years} currentMonth={currentMonth} />
    </>
  );
}

type ReportBodyProps = {
  filters: ReportFilters;
  options: ReportOptions;
  years: number[];
  currentMonth: MonthKey;
};

function NoData({ label }: { label: string }) {
  return (
    <EmptyState
      icon={SearchX}
      title="Sem dados neste período"
      description={`Nenhuma receita ou despesa em ${label} com os filtros escolhidos. Escolha outro período ou limpe os filtros de categoria e conta.`}
    />
  );
}

async function ReportBody({ filters, options, years, currentMonth }: ReportBodyProps) {
  const scope = { categoryId: filters.categoryId, accountId: filters.accountId };
  const label = periodLabel(filters.period);

  switch (filters.tab) {
    case "mensal": {
      const months = yearMonths(filters.period);
      const rows = await getSummaryRows(months, scope);
      if (rows.length === 0) return <NoData label={label} />;
      return <MonthlyReport period={filters.period} months={months} rows={rows} />;
    }

    case "categorias": {
      const months = periodMonths(filters.period);
      const rows = await getSummaryRows(months, scope);
      if (rows.length === 0) return <NoData label={label} />;
      return (
        <CategoryReport
          filters={filters}
          slices={totalsByCategory(rows, months, filters.flow, options.categories)}
          label={label}
        />
      );
    }

    case "evolucao": {
      const points = await getBalanceHistory(
        evolutionMonths(filters.period, currentMonth),
        filters.accountId,
      );
      const account = options.accounts.find((item) => item.id === filters.accountId);
      return (
        <EvolutionReport
          points={points}
          accountName={account?.name ?? null}
          categoryFiltered={filters.categoryId !== null}
        />
      );
    }

    case "comparar": {
      const currentMonths = periodMonths(filters.period);
      const comparedMonths = periodMonths(filters.compareTo);
      const [currentRows, comparedRows] = await Promise.all([
        getSummaryRows(currentMonths, scope),
        getSummaryRows(comparedMonths, scope),
      ]);
      if (currentRows.length === 0 && comparedRows.length === 0) {
        return <NoData label={`${label} nem em ${periodLabel(filters.compareTo)}`} />;
      }
      const current = { rows: currentRows, months: currentMonths };
      const compared = { rows: comparedRows, months: comparedMonths };
      return (
        <ComparisonReport
          filters={filters}
          options={compareOptions(filters.period, years)}
          current={periodTotals(currentRows, currentMonths)}
          compared={periodTotals(comparedRows, comparedMonths)}
          expenses={compareByCategory(current, compared, "expense", options.categories)}
          incomes={compareByCategory(current, compared, "income", options.categories)}
        />
      );
    }
  }
}

/** Esqueleto da página enquanto os dados carregam. */
function ReportsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando relatórios">
      <Skeleton className="mb-2 h-8 w-40" />
      <Skeleton className="mb-8 h-4 w-64" />
      <Skeleton className="mb-6 h-40 rounded-2xl" />
      <Skeleton className="mb-6 h-11 w-96 max-w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="mt-6 h-80 rounded-2xl" />
    </div>
  );
}
