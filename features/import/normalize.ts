import { isIsoDate } from "@/lib/dates";

// Normalização das linhas de extrato (OFX e CSV) para um formato único.
// Funções puras, sem acesso ao banco, cobertas por testes unitários.

/** Linha de extrato já interpretada, antes de qualquer gravação. */
export type StatementRow = {
  /** Número da linha (OFX: ordem da movimentação; CSV: linha do arquivo), para mensagens. */
  line: number;
  /** AAAA-MM-DD. */
  date: string;
  /** Centavos com sinal: positivo entra na conta, negativo sai. */
  amountCents: number;
  description: string;
  /** Identificador do banco (FITID do OFX), quando houver. */
  externalId: string | null;
};

/** Aviso de linha ignorada na leitura (cabeçalho, rodapé, saldo, linha inválida). */
export type SkippedLine = { line: number; reason: string };

export const MAX_DESCRIPTION_LENGTH = 200;

/** Limpa a descrição: espaços repetidos, caracteres de controle e tamanho máximo. */
export function cleanDescription(text: string): string {
  return text
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_DESCRIPTION_LENGTH);
}

/**
 * Descrição normalizada para comparar movimentações: sem acentos, minúsculas,
 * só letras, números e espaços simples.
 */
export function normalizeDescription(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Valor de extrato em centavos com sinal, sem ponto flutuante. Aceita
 * "1.250,00", "-1250.00", "1,250.00", "R$ -12,30", "12,30-", "(12,30)" e
 * "12,30 D" (débito). Devolve null se não for um valor.
 */
export function parseStatementAmount(input: string): number | null {
  let text = input.replace(/R\$/gi, "").replace(/[\s ]/g, "");
  if (text === "") return null;

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/[DC]$/i.test(text)) {
    negative = negative || /D$/i.test(text);
    text = text.slice(0, -1);
  }
  if (text.startsWith("-")) {
    negative = !negative;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }
  if (text.endsWith("-")) {
    negative = !negative;
    text = text.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return null;

  const lastDot = text.lastIndexOf(".");
  const lastComma = text.lastIndexOf(",");
  let integerPart: string;
  let fraction = "";
  const decimalIndex = (() => {
    if (lastDot >= 0 && lastComma >= 0) return Math.max(lastDot, lastComma);
    const index = Math.max(lastDot, lastComma);
    if (index < 0) return -1;
    const separator = text[index] ?? "";
    const digitsAfter = text.length - index - 1;
    // Um separador só com 1 ou 2 dígitos depois é decimal; com 3, é milhar.
    const occurrences = text.split(separator).length - 1;
    return occurrences === 1 && digitsAfter >= 1 && digitsAfter <= 2 ? index : -1;
  })();
  if (decimalIndex >= 0) {
    integerPart = text.slice(0, decimalIndex);
    fraction = text.slice(decimalIndex + 1);
    if (fraction.length === 0 || fraction.length > 2 || /\D/.test(fraction)) return null;
  } else {
    integerPart = text;
  }
  // Separador de milhar só em grupos de 3 dígitos: "1.250" e "12.345.678".
  if (/[.,]/.test(integerPart)) {
    const groups = integerPart.split(/[.,]/);
    const separators = new Set(integerPart.replace(/\d/g, ""));
    const decimalSeparator = decimalIndex >= 0 ? text[decimalIndex] : null;
    if (
      separators.size !== 1 ||
      separators.has(decimalSeparator ?? "") ||
      !/^\d{1,3}$/.test(groups[0] ?? "") ||
      groups.slice(1).some((group) => !/^\d{3}$/.test(group))
    ) {
      return null;
    }
  }
  const digits = integerPart.replace(/[.,]/g, "");
  if (!/^\d+$/.test(digits === "" ? "0" : digits)) return null;
  if (digits.length > 12) return null;

  const cents = Number(digits === "" ? "0" : digits) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Data de extrato: DD/MM/AAAA, DD/MM/AA, AAAA-MM-DD ou AAAAMMDD (OFX). */
export function parseStatementDate(input: string): string | null {
  const text = input.trim();
  let match = /^(\d{2})[/.-](\d{2})[/.-](\d{4})$/.exec(text);
  if (match) return checked(`${match[3]}-${match[2]}-${match[1]}`);
  match = /^(\d{2})[/.-](\d{2})[/.-](\d{2})$/.exec(text);
  if (match) return checked(`20${match[3]}-${match[2]}-${match[1]}`);
  match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (match) return checked(`${match[1]}-${match[2]}-${match[3]}`);
  match = /^(\d{4})(\d{2})(\d{2})/.exec(text);
  if (match) return checked(`${match[1]}-${match[2]}-${match[3]}`);
  return null;
}

function checked(iso: string): string | null {
  return isIsoDate(iso) ? iso : null;
}

/**
 * Texto do arquivo: UTF-8 quando válido; senão Windows-1252, comum em
 * extratos de bancos brasileiros. Remove a marca BOM.
 */
export function decodeStatement(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.replace(/^﻿/, "");
}
