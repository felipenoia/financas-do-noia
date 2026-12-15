import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { SelectField } from "@/components/shared/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { capitalizeFirst, formatMonthLong, type MonthKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { reportHref, type ReportFilters } from "../filters";
import type { ReportOptions } from "../queries";

type ReportFiltersFormProps = {
  filters: ReportFilters;
  options: ReportOptions;
  years: number[];
};

const MONTH_NUMBERS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));

function monthName(month: string): string {
  return capitalizeFirst(formatMonthLong(`2000-${month}` as MonthKey).replace(/ de 2000$/, ""));
}

function archivedSuffix(archived: boolean): string {
  return archived ? " (arquivada)" : "";
}

/**
 * Filtros dos relatórios (mês, ano, categoria, conta) como formulário GET:
 * funciona sem JavaScript e o resultado fica na URL.
 */
export function ReportFiltersForm({ filters, options, years }: ReportFiltersFormProps) {
  const { period } = filters;
  const year = period.kind === "month" ? Number(period.month.slice(0, 4)) : period.year;
  const month = period.kind === "month" ? period.month.slice(5, 7) : "";
  const scoped = filters.categoryId !== null || filters.accountId !== null;
  const yearOptions = years.includes(year) ? years : [...years, year].sort((a, b) => b - a);

  return (
    <form
      method="get"
      action="/relatorios"
      role="search"
      aria-label="Filtros do relatório"
      className="mb-6 rounded-2xl border bg-card p-4 md:p-5"
    >
      {filters.tab !== "mensal" ? <input type="hidden" name="aba" value={filters.tab} /> : null}
      {filters.tab === "categorias" && filters.flow === "income" ? (
        <input type="hidden" name="tipo" value="receita" />
      ) : null}

      <p className="mb-4 flex items-center gap-2 text-sm font-medium">
        <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        Filtros
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SelectField name="mes" id="filtro-mes" label="Mês" defaultValue={month}>
          <option value="">Ano inteiro</option>
          {MONTH_NUMBERS.map((value) => (
            <option key={value} value={value}>
              {monthName(value)}
            </option>
          ))}
        </SelectField>
        <SelectField name="ano" id="filtro-ano" label="Ano" defaultValue={String(year)}>
          {yearOptions.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </SelectField>
        <SelectField
          name="categoria"
          id="filtro-categoria"
          label="Categoria"
          defaultValue={filters.categoryId ?? ""}
        >
          <option value="">Todas</option>
          {(["expense", "income"] as const).map((kind) => (
            <optgroup key={kind} label={kind === "expense" ? "Despesas" : "Receitas"}>
              {options.categories
                .filter((category) => category.kind === kind)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {archivedSuffix(category.archived)}
                  </option>
                ))}
            </optgroup>
          ))}
        </SelectField>
        <SelectField
          name="conta"
          id="filtro-conta"
          label="Conta"
          defaultValue={filters.accountId ?? ""}
        >
          <option value="">Todas</option>
          {options.accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
              {archivedSuffix(account.archived)}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="mt-4 flex gap-2">
        <Button type="submit" size="lg" className="h-10 px-4">
          Aplicar filtros
        </Button>
        {scoped ? (
          <Link
            href={reportHref(filters, { categoryId: null, accountId: null })}
            className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-10 px-4")}
          >
            Limpar categoria e conta
          </Link>
        ) : null}
      </div>
    </form>
  );
}
