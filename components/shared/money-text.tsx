import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

type MoneyTextProps = {
  /** Valor em centavos. */
  cents: number | bigint;
  /**
   * Cor do valor: receitas em verde claro e despesas em #F18B8B (seção 8 do
   * planejamento). "auto" usa o sinal do valor.
   */
  tone?: "neutral" | "income" | "expense" | "auto";
  className?: string;
};

const toneClasses = {
  neutral: "text-foreground",
  income: "text-income",
  expense: "text-expense",
} as const;

/** Valor financeiro com algarismos tabulares, para alinhar colunas. */
export function MoneyText({ cents, tone = "neutral", className }: MoneyTextProps) {
  const resolved =
    tone === "auto" ? (cents < 0 ? "expense" : cents > 0 ? "income" : "neutral") : tone;
  return (
    <span className={cn("font-semibold tabular-nums", toneClasses[resolved], className)}>
      {formatCents(cents)}
    </span>
  );
}
