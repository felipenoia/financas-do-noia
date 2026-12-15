// Planilha CSV das movimentações (P7). Funções puras, testadas em
// tests/unit/account-export.test.ts.

/** Separador ";" e BOM: o Excel em português abre com acentos e colunas certas. */
export const CSV_SEPARATOR = ";";
export const CSV_BOM = "﻿";

/**
 * Texto escrito pelo usuário ou vindo de extratos pode começar com =, +, - ou
 * @ e ser executado como fórmula pela planilha (injeção de fórmula). Esses
 * textos ganham um apóstrofo na frente, que a planilha mostra como texto.
 */
export function protectFormula(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function quote(cell: string): string {
  return /[";\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export type CsvCell = { text: string } | { number: string };

/** Célula de texto livre (protegida) ou número gerado pelo app (sem proteção). */
export const text = (value: string | null | undefined): CsvCell => ({ text: value ?? "" });
export const number = (value: string): CsvCell => ({ number: value });

export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header.map(quote).join(CSV_SEPARATOR)];
  for (const row of rows) {
    lines.push(
      row
        .map((cell) => quote("text" in cell ? protectFormula(cell.text) : cell.number))
        .join(CSV_SEPARATOR),
    );
  }
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}

/** Centavos com sinal no formato brasileiro, sem "R$": -123456 → "-1.234,56". */
export function centsToDecimal(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const integer = Math.trunc(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const decimal = (abs % 100).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${integer},${decimal}`;
}
