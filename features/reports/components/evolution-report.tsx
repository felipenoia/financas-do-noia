import { Info } from "lucide-react";
import { MoneyText } from "@/components/shared/money-text";
import { SectionCard } from "@/components/shared/section-card";
import { capitalizeFirst, formatMonthLong } from "@/lib/dates";
import type { BalancePoint } from "../queries";
import { BalanceChart } from "./balance-chart";
import { ScrollTable } from "@/components/shared/scroll-table";

type EvolutionReportProps = {
  points: BalancePoint[];
  /** Nome da conta filtrada, ou null para o total das contas ativas. */
  accountName: string | null;
  categoryFiltered: boolean;
};

/** Aba Evolução: saldo no fim de cada mês e a variação mês a mês. */
export function EvolutionReport({ points, accountName, categoryFiltered }: EvolutionReportProps) {
  const first = points[0];
  const last = points[points.length - 1];
  const scope = accountName ? `da conta ${accountName}` : "das contas ativas";

  return (
    <div className="flex flex-col gap-6">
      {categoryFiltered ? (
        <p className="flex items-start gap-2 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />O saldo considera todas as
          categorias. O filtro de categoria não se aplica a esta aba.
        </p>
      ) : null}

      <SectionCard
        title="Saldo no fim de cada mês"
        description={`Saldo ${scope}, só com o que já foi pago.`}
      >
        <BalanceChart data={points} />
        {first && last ? (
          <p className="mt-4 text-sm text-muted-foreground">
            De {formatMonthLong(first.month)} a {formatMonthLong(last.month)}, o saldo foi de{" "}
            <MoneyText cents={first.balanceCents} className="font-medium" /> para{" "}
            <MoneyText cents={last.balanceCents} className="font-medium" />.
          </p>
        ) : null}
      </SectionCard>

      <SectionCard title="Mês a mês" description="Variação = saldo do mês − saldo do mês anterior.">
        <ScrollTable label="Tabela de saldo mês a mês" className="-mx-5 px-5 md:mx-0 md:px-0">
          <table className="w-full min-w-xs text-sm">
            <caption className="sr-only">Saldo no fim de cada mês e variação</caption>
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-medium">
                  Mês
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Saldo
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Variação
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((point, index) => {
                const previous = index > 0 ? points[index - 1] : undefined;
                return (
                  <tr key={point.month} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                      {capitalizeFirst(formatMonthLong(point.month))}
                    </th>
                    <td className="py-2.5 pr-3 text-right">
                      <MoneyText cents={point.balanceCents} className="font-medium" />
                    </td>
                    <td className="py-2.5 text-right">
                      {previous ? (
                        <MoneyText
                          cents={point.balanceCents - previous.balanceCents}
                          tone="auto"
                          className="font-medium"
                        />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollTable>
      </SectionCard>
    </div>
  );
}
