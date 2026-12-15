import { z } from "@/lib/zod";
import { parseMonthKey, type MonthKey } from "@/lib/dates";
import type { TransactionFilters } from "./queries";

// Filtros da lista de movimentações, lidos da URL. Valores em português na
// URL (decisão T2); qualquer valor inválido é simplesmente ignorado.

type SearchParams = Record<string, string | string[] | undefined>;

const TYPE_FROM_URL = {
  despesa: "expense",
  receita: "income",
  transferencia: "transfer",
} as const;
const STATUS_FROM_URL = { paga: "paid", pendente: "pending" } as const;
export const TYPE_TO_URL = {
  expense: "despesa",
  income: "receita",
  transfer: "transferencia",
} as const;
const STATUS_TO_URL = { paid: "paga", pending: "pendente" } as const;

export const SEARCH_MAX_LENGTH = 100;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function fromMap<K extends string, V>(map: Record<K, V>, value: string | undefined): V | null {
  return value !== undefined && Object.hasOwn(map, value) ? map[value as K] : null;
}

const uuid = z.uuid();

export function parseTransactionFilters(
  params: SearchParams,
  currentMonth: MonthKey,
): TransactionFilters {
  const categoryId = single(params.categoria);
  const accountId = single(params.conta);
  const search = single(params.busca)?.trim().slice(0, SEARCH_MAX_LENGTH);
  return {
    month: parseMonthKey(single(params.mes)) ?? currentMonth,
    type: fromMap(TYPE_FROM_URL, single(params.tipo)),
    status: fromMap(STATUS_FROM_URL, single(params.situacao)),
    categoryId: uuid.safeParse(categoryId).success ? (categoryId ?? null) : null,
    accountId: uuid.safeParse(accountId).success ? (accountId ?? null) : null,
    search: search ? search : null,
  };
}

/** Filtros (sem o mês) como parâmetros de URL, para manter ao trocar de mês. */
export function filtersToParams(filters: TransactionFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.type) params.tipo = TYPE_TO_URL[filters.type];
  if (filters.status) params.situacao = STATUS_TO_URL[filters.status];
  if (filters.categoryId) params.categoria = filters.categoryId;
  if (filters.accountId) params.conta = filters.accountId;
  if (filters.search) params.busca = filters.search;
  return params;
}

export function hasActiveFilters(filters: TransactionFilters): boolean {
  return Object.keys(filtersToParams(filters)).length > 0;
}
