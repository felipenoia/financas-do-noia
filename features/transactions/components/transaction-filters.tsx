import { Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { SelectField } from "@/components/shared/select-field";
import { periodHref } from "@/components/shared/period-nav";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { hasActiveFilters, SEARCH_MAX_LENGTH, TYPE_TO_URL } from "../filters";
import type { TransactionFilters, TransactionFormOptions } from "../queries";

type TransactionFiltersFormProps = {
  filters: TransactionFilters;
  options: TransactionFormOptions;
  currentMonth: string;
};

/**
 * Filtros da lista como formulário GET comum: funciona sem JavaScript e o
 * resultado fica na URL (dá para voltar ou compartilhar o endereço).
 */
export function TransactionFiltersForm({
  filters,
  options,
  currentMonth,
}: TransactionFiltersFormProps) {
  const active = hasActiveFilters(filters);
  const keepMonth = filters.month !== currentMonth;

  return (
    <form method="get" action="/movimentacoes" className="mb-6 flex flex-col gap-3" role="search">
      {keepMonth ? <input type="hidden" name="mes" value={filters.month} /> : null}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="busca"
            aria-label="Buscar pela descrição"
            placeholder="Buscar pela descrição"
            maxLength={SEARCH_MAX_LENGTH}
            defaultValue={filters.search ?? ""}
            className="h-11 pl-9"
          />
        </div>
        <Button type="submit" size="lg" className="h-11 px-4">
          Buscar
        </Button>
      </div>

      <details open={active} className="group rounded-2xl border bg-card px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
          Filtros
          {active ? <span className="text-xs text-income">(ativos)</span> : null}
        </summary>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField name="tipo" label="Tipo" defaultValue={typeValue(filters)}>
            <option value="">Todos</option>
            <option value="despesa">Despesas</option>
            <option value="receita">Receitas</option>
            <option value="transferencia">Transferências</option>
          </SelectField>
          <SelectField name="situacao" label="Situação" defaultValue={statusValue(filters)}>
            <option value="">Todas</option>
            <option value="paga">Pagas ou recebidas</option>
            <option value="pendente">Pendentes</option>
          </SelectField>
          <SelectField name="categoria" label="Categoria" defaultValue={filters.categoryId ?? ""}>
            <option value="">Todas</option>
            <optgroup label="Despesas">
              {options.categories
                .filter((category) => category.kind === "expense")
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Receitas">
              {options.categories
                .filter((category) => category.kind === "income")
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </optgroup>
          </SelectField>
          <SelectField name="conta" label="Conta" defaultValue={filters.accountId ?? ""}>
            <option value="">Todas</option>
            {options.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="mt-4 flex gap-2">
          <Button type="submit" size="lg" className="h-10 px-4">
            Aplicar filtros
          </Button>
          {active ? (
            <Link
              href={periodHref("/movimentacoes", keepMonth ? filters.month : null)}
              className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-10 px-4")}
            >
              Limpar
            </Link>
          ) : null}
        </div>
      </details>
    </form>
  );
}

function typeValue(filters: TransactionFilters): string {
  return filters.type ? TYPE_TO_URL[filters.type] : "";
}

function statusValue(filters: TransactionFilters): string {
  return filters.status === "paid" ? "paga" : filters.status === "pending" ? "pendente" : "";
}
