// Valores monetários são inteiros em centavos (decisão da Fase 1: bigint no banco).
// A formatação nunca divide por 100 em ponto flutuante: monta a string decimal
// exata e deixa o Intl aplicar o formato brasileiro (R$ 1.250,00).

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function toBigIntCents(cents: number | bigint): bigint {
  if (typeof cents === "bigint") return cents;
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Valor em centavos inválido: ${cents}`);
  }
  return BigInt(cents);
}

/** Formata centavos como moeda brasileira. Ex.: 125000 → "R$ 1.250,00". */
export function formatCents(cents: number | bigint): string {
  const value = toBigIntCents(cents);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const decimal = `${negative ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
  return brlFormatter.format(decimal as Intl.StringNumericLiteral);
}

/** Maior valor aceito num lançamento: R$ 999.999.999,99. */
export const MAX_AMOUNT_CENTS = 99_999_999_999;

const COMMA_DECIMAL = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;
const DOT_DECIMAL = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Converte o valor digitado pelo usuário em centavos, sem ponto flutuante.
 * Aceita "1.250,00", "1250,5", "1250", "R$ 12,30" e também "12.30" (ponto
 * como decimal, comum em teclados configurados em inglês). Devolve null se o
 * texto não for um valor válido. Sinal negativo não é aceito: o tipo
 * (receita ou despesa) define a direção.
 */
export function parseAmountToCents(input: string): number | null {
  const text = input.replace(/R\$/gi, "").replace(/[\s ]/g, "");
  if (text === "") return null;
  const match = COMMA_DECIMAL.exec(text) ?? DOT_DECIMAL.exec(text);
  if (!match) return null;
  const integerPart = (match[1] ?? "").replace(/\./g, "");
  const fraction = (match[2] ?? "").padEnd(2, "0");
  if (integerPart.length > 12) return null;
  const cents = Number(integerPart) * 100 + Number(fraction);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Centavos no formato de edição, sem símbolo nem milhar: 125050 → "1250,50". */
export function centsToInput(cents: number): string {
  const abs = Math.abs(cents);
  return `${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}
