import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { addMonths, capitalizeFirst, formatMonthLong, type MonthKey } from "@/lib/dates";
import { cn } from "@/lib/utils";

type PeriodNavProps = {
  month: MonthKey;
  currentMonth: MonthKey;
  /** Página do seletor (ex.: "/painel"). */
  basePath: string;
  /** Outros filtros a manter na URL ao trocar de mês. */
  params?: Record<string, string>;
};

/** Endereço da página para um mês; o mês atual não aparece na URL. */
export function periodHref(
  basePath: string,
  month: MonthKey | null,
  params: Record<string, string> = {},
): string {
  const query = new URLSearchParams(params);
  if (month) query.set("mes", month);
  const search = query.toString();
  return search ? `${basePath}?${search}` : basePath;
}

/**
 * Seletor de mês (painel e movimentações). Usa links comuns (o mês vai na URL), então
 * funciona sem JavaScript e o botão "voltar" do navegador volta ao mês anterior.
 */
export function PeriodNav({ month, currentMonth, basePath, params }: PeriodNavProps) {
  const href = (target: MonthKey) =>
    periodHref(basePath, target === currentMonth ? null : target, params);
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  const iconButton = cn(buttonVariants({ variant: "outline", size: "icon-lg" }), "rounded-xl");

  return (
    <nav aria-label="Período" className="flex items-center gap-2">
      <Link
        href={href(previous)}
        className={iconButton}
        aria-label={`Mês anterior: ${formatMonthLong(previous)}`}
      >
        <ChevronLeft aria-hidden="true" />
      </Link>
      <p
        className="min-w-40 text-center text-sm font-medium"
        aria-live="polite"
        data-testid="periodo-atual"
      >
        {capitalizeFirst(formatMonthLong(month))}
      </p>
      <Link
        href={href(next)}
        className={iconButton}
        aria-label={`Próximo mês: ${formatMonthLong(next)}`}
      >
        <ChevronRight aria-hidden="true" />
      </Link>
      {month !== currentMonth ? (
        <Link
          href={href(currentMonth)}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-income")}
        >
          Mês atual
        </Link>
      ) : null}
    </nav>
  );
}
