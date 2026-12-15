"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatMonthLong, formatMonthShort, type MonthKey } from "@/lib/dates";
import { formatCents } from "@/lib/money";

// Uma série só (o saldo), então sem legenda: o título do cartão a nomeia.
// Verde claro da identidade visual, linha de 2px e pontos de 8px.
const chartConfig = {
  balanceCents: { label: "Saldo no fim do mês", color: "#6EE7A5" },
} satisfies ChartConfig;

const axisFormatter = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

type BalanceChartProps = { data: Array<{ month: MonthKey; balanceCents: number }> };

export function BalanceChart({ data }: BalanceChartProps) {
  // O rótulo do eixo inclui o ano quando a série atravessa a virada do ano.
  const crossesYear = new Set(data.map((point) => point.month.slice(0, 4))).size > 1;
  const points = data.map((point) => ({
    ...point,
    label: crossesYear
      ? `${formatMonthShort(point.month)}/${point.month.slice(2, 4)}`
      : formatMonthShort(point.month),
  }));
  const monthByLabel = new Map(points.map((point) => [point.label, point.month]));
  const hasNegative = data.some((point) => point.balanceCents < 0);

  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full" aria-hidden="true">
      <LineChart accessibilityLayer={false} data={points} margin={{ left: 0, right: 12, top: 8 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={60}
          tickFormatter={(value: number) => axisFormatter.format(value / 100)}
        />
        {hasNegative ? <ReferenceLine y={0} stroke="var(--border)" /> : null}
        <ChartTooltip
          cursor={{ strokeOpacity: 0.5 }}
          content={
            <ChartTooltipContent
              labelFormatter={(label) => {
                const month = monthByLabel.get(String(label));
                return month ? formatMonthLong(month) : String(label);
              }}
              formatter={(value) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{chartConfig.balanceCents.label}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatCents(Number(value))}
                  </span>
                </div>
              )}
            />
          }
        />
        <Line
          dataKey="balanceCents"
          type="linear"
          stroke="var(--color-balanceCents)"
          strokeWidth={2}
          dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }}
          activeDot={{ r: 5 }}
          // Sem animação: a linha aparece inteira de uma vez, nunca pela metade.
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
