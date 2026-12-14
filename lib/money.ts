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
