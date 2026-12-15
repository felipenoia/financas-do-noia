"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatCents } from "@/lib/money";

export type ComparisonBar = { name: string; currentCents: number; comparedCents: number };

type ComparisonChartProps = {
  data: ComparisonBar[];
  currentLabel: string;
  comparedLabel: string;
};

const axisFormatter = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

// O período escolhido usa o verde principal; o período comparado, o cinza do
// texto secundário (contexto). Par validado no fundo dos cartões (#19231D):
// separação ΔE 17,4 (visão normal) e 10,8 (daltonismo), contraste ≥ 3:1.
const CURRENT_COLOR = "#16A36A";
const COMPARED_COLOR = "#A7B4AB";
const ROW_HEIGHT = 48;

/** Barras horizontais agrupadas: cada categoria nos dois períodos. */
export function ComparisonChart({ data, currentLabel, comparedLabel }: ComparisonChartProps) {
  const chartConfig = {
    currentCents: { label: currentLabel, color: CURRENT_COLOR },
    comparedCents: { label: comparedLabel, color: COMPARED_COLOR },
  } satisfies ChartConfig;

  return (
    <div>
      <ul
        className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"
        aria-hidden="true"
      >
        {(Object.keys(chartConfig) as Array<keyof typeof chartConfig>).map((key) => (
          <li key={key} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: chartConfig[key].color }}
            />
            {chartConfig[key].label}
          </li>
        ))}
      </ul>
      <ChartContainer
        config={chartConfig}
        className="aspect-auto w-full"
        style={{ height: data.length * ROW_HEIGHT + 32 }}
        aria-hidden="true"
      >
        <BarChart
          accessibilityLayer={false}
          data={data}
          layout="vertical"
          barGap={2}
          margin={{ left: 0, right: 12 }}
        >
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => axisFormatter.format(value / 100)}
          />
          <YAxis
            type="category"
            dataKey="name"
            tickLine={false}
            axisLine={false}
            width={96}
            tickFormatter={(value: string) =>
              value.length > 13 ? `${value.slice(0, 12)}…` : value
            }
          />
          <ChartTooltip
            cursor={{ opacity: 0.4 }}
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {chartConfig[name as keyof typeof chartConfig]?.label ?? name}
                    </span>
                    <span className="font-medium text-foreground tabular-nums">
                      {formatCents(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />
          <Bar dataKey="currentCents" fill="var(--color-currentCents)" radius={[0, 4, 4, 0]} />
          <Bar dataKey="comparedCents" fill="var(--color-comparedCents)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
