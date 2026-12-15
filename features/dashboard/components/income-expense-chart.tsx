"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatMonthLong, type MonthKey } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import type { MonthlyPoint } from "../summary";

// Cores da identidade visual (seção 5): verde claro para receitas e #F18B8B
// para despesas. A legenda e o tooltip nomeiam cada série, então a
// identificação nunca depende só da cor.
const chartConfig = {
  incomeCents: { label: "Receitas", color: "#6EE7A5" },
  expenseCents: { label: "Despesas", color: "#F18B8B" },
} satisfies ChartConfig;

const axisFormatter = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Eixo em reais, compacto (ex.: "1,2 mil"). Os valores chegam em centavos. */
function formatAxis(cents: number): string {
  return axisFormatter.format(cents / 100);
}

type IncomeExpenseChartProps = { data: MonthlyPoint[] };

export function IncomeExpenseChart({ data }: IncomeExpenseChartProps) {
  const labelByMonth = new Map<string, MonthKey>(data.map((point) => [point.label, point.month]));

  return (
    <div>
      <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full" aria-hidden="true">
        <BarChart
          accessibilityLayer={false}
          data={data}
          barGap={2}
          margin={{ left: 0, right: 4, top: 8 }}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(value: number) => formatAxis(value)}
          />
          <ChartTooltip
            cursor={{ opacity: 0.4 }}
            content={
              <ChartTooltipContent
                labelFormatter={(label) => {
                  const month = labelByMonth.get(String(label));
                  return month ? formatMonthLong(month) : String(label);
                }}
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
          <Bar dataKey="incomeCents" fill="var(--color-incomeCents)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="expenseCents" fill="var(--color-expenseCents)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>

      {/* Legenda própria, na ordem fixa receitas → despesas. */}
      <ul
        className="mt-3 flex justify-center gap-5 text-xs text-muted-foreground"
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

      {/* Versão em tabela para leitores de tela (o gráfico fica oculto para eles). */}
      {/* O sr-only fica num div: tabelas ignoram overflow e largura de 1px. */}
      <div className="sr-only">
        <table>
          <caption>Receitas e despesas por mês</caption>
          <thead>
            <tr>
              <th scope="col">Mês</th>
              <th scope="col">Receitas</th>
              <th scope="col">Despesas</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.month}>
                <th scope="row">{formatMonthLong(point.month)}</th>
                <td>{formatCents(point.incomeCents)}</td>
                <td>{formatCents(point.expenseCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
