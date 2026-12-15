import Link from "next/link";
import { MoneyText } from "@/components/shared/money-text";
import { SectionCard } from "@/components/shared/section-card";
import { CategoryBreakdown } from "@/features/dashboard/components/category-breakdown";
import type { CategorySlice } from "@/features/dashboard/summary";
import { cn } from "@/lib/utils";
import { reportHref, type ReportFilters } from "../filters";

type CategoryReportProps = {
  filters: ReportFilters;
  slices: CategorySlice[];
  label: string;
};

/** Aba Por categoria: despesas ou receitas do período, da maior para a menor. */
export function CategoryReport({ filters, slices, label }: CategoryReportProps) {
  const isExpense = filters.flow === "expense";
  const total = slices.reduce((sum, slice) => sum + slice.totalCents, 0);
  const noun = isExpense ? "despesa" : "receita";

  return (
    <SectionCard
      title={`${isExpense ? "Despesas" : "Receitas"} por categoria`}
      description={`Em ${label}, incluindo pendentes.`}
    >
      <nav aria-label="Tipo" className="mb-5 flex w-max gap-1 rounded-xl border bg-input/30 p-1">
        {(["expense", "income"] as const).map((flow) => (
          <Link
            key={flow}
            href={reportHref(filters, { flow })}
            aria-current={filters.flow === flow ? "page" : undefined}
            className={cn(
              "flex h-9 items-center rounded-lg px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
              filters.flow === flow && "bg-secondary text-foreground",
            )}
          >
            {flow === "expense" ? "Despesas" : "Receitas"}
          </Link>
        ))}
      </nav>

      {slices.length > 0 ? (
        <>
          <CategoryBreakdown
            slices={slices}
            maxVisible={slices.length}
            tone={filters.flow}
            label={`${isExpense ? "Despesas" : "Receitas"} por categoria`}
          />
          <p className="mt-6 flex items-baseline justify-between border-t pt-4 text-sm">
            <span className="text-muted-foreground">Total</span>
            <MoneyText cents={total} tone={filters.flow} />
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhuma {noun} em {label} com os filtros escolhidos.
        </p>
      )}
    </SectionCard>
  );
}
