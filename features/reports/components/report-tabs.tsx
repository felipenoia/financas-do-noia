import Link from "next/link";
import { cn } from "@/lib/utils";
import { reportHref, type ReportFilters, type ReportTab } from "../filters";

const TAB_LABELS: Record<ReportTab, string> = {
  mensal: "Mensal",
  categorias: "Por categoria",
  evolucao: "Evolução",
  comparar: "Comparar períodos",
};

/** Abas do relatório como links: os filtros continuam valendo em todas. */
export function ReportTabs({ filters }: { filters: ReportFilters }) {
  return (
    <nav aria-label="Tipo de relatório" className="mb-6">
      <ul className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 sm:flex sm:w-max">
        {(Object.keys(TAB_LABELS) as ReportTab[]).map((tab) => {
          const active = tab === filters.tab;
          return (
            <li key={tab}>
              <Link
                href={reportHref(filters, { tab })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center justify-center rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active && "bg-secondary text-foreground",
                )}
              >
                {TAB_LABELS[tab]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
