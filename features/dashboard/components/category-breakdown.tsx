import { MoneyText } from "@/components/shared/money-text";
import { cn } from "@/lib/utils";
import type { CategorySlice } from "../summary";

type CategoryBreakdownProps = {
  slices: CategorySlice[];
  /** Categorias exibidas individualmente; o restante é somado em "Outras". */
  maxVisible?: number;
  /** Cor da barra: despesas (padrão) ou receitas. */
  tone?: "expense" | "income";
  label?: string;
};

const DEFAULT_MAX_VISIBLE = 6;

const shareFormatter = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 0,
});

/**
 * Despesas do mês por categoria, em barras horizontais ordenadas. A barra usa
 * uma única cor (magnitude); a cor da categoria aparece só no marcador ao lado
 * do nome, junto do texto, para identificação.
 */
export function CategoryBreakdown({
  slices,
  maxVisible = DEFAULT_MAX_VISIBLE,
  tone = "expense",
  label = "Despesas por categoria",
}: CategoryBreakdownProps) {
  const visible = slices.slice(0, maxVisible);
  const rest = slices.slice(maxVisible);
  const rows =
    rest.length > 0
      ? [
          ...visible,
          {
            id: "outras",
            name: `Outras (${rest.length})`,
            color: "#A7B4AB",
            totalCents: rest.reduce((sum, slice) => sum + slice.totalCents, 0),
            share: rest.reduce((sum, slice) => sum + slice.share, 0),
          },
        ]
      : visible;
  const largestShare = rows.reduce((max, row) => Math.max(max, row.share), 0);

  return (
    <ul className="flex flex-col gap-4" aria-label={label}>
      {rows.map((row) => (
        <li key={row.id}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
                aria-hidden="true"
              />
              <span className="truncate">{row.name}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-2">
              <MoneyText cents={row.totalCents} className="font-medium" />
              <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
                {shareFormatter.format(row.share)}
              </span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-secondary" aria-hidden="true">
            <div
              className={cn(
                "h-full rounded-full",
                tone === "expense" ? "bg-expense/80" : "bg-income/80",
              )}
              style={{ width: `${largestShare > 0 ? (row.share / largestShare) * 100 : 0}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
