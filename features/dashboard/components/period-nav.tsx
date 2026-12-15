import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { addMonths, capitalizeFirst, formatMonthLong, type MonthKey } from "@/lib/dates";
import { cn } from "@/lib/utils";

type PeriodNavProps = { month: MonthKey; currentMonth: MonthKey };

export function dashboardHref(month: MonthKey, currentMonth: MonthKey): string {
  return month === currentMonth ? "/painel" : `/painel?mes=${month}`;
}

/**
 * Seletor de período do painel. Usa links comuns (o mês vai na URL), então
 * funciona sem JavaScript e o botão "voltar" do navegador volta ao mês anterior.
 */
export function PeriodNav({ month, currentMonth }: PeriodNavProps) {
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  const iconButton = cn(buttonVariants({ variant: "outline", size: "icon-lg" }), "rounded-xl");

  return (
    <nav aria-label="Período" className="flex items-center gap-2">
      <Link
        href={dashboardHref(previous, currentMonth)}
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
        href={dashboardHref(next, currentMonth)}
        className={iconButton}
        aria-label={`Próximo mês: ${formatMonthLong(next)}`}
      >
        <ChevronRight aria-hidden="true" />
      </Link>
      {month !== currentMonth ? (
        <Link
          href="/painel"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-income")}
        >
          Mês atual
        </Link>
      ) : null}
    </nav>
  );
}
