import { z } from "@/lib/zod";
import type { FlowType } from "@/features/dashboard/summary";
import {
  addMonths,
  formatMonthLong,
  formatMonthShort,
  monthsEndingAt,
  parseMonthKey,
  type MonthKey,
} from "@/lib/dates";

// Filtros dos relatórios, lidos da URL (valores em português, decisão T2).
// Funções puras: qualquer valor inválido volta ao padrão em vez de quebrar.
//
//   aba       mensal | categorias | evolucao | comparar
//   ano       AAAA
//   mes       MM (com ano) ou AAAA-MM; vazio com ano = o ano inteiro
//   categoria id da categoria
//   conta     id da conta
//   tipo      despesa | receita (aba Por categoria)
//   comparar  AAAA-MM ou AAAA, com a mesma granularidade do período

export const REPORT_TABS = ["mensal", "categorias", "evolucao", "comparar"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

export type ReportPeriod = { kind: "month"; month: MonthKey } | { kind: "year"; year: number };

export type ReportFilters = {
  tab: ReportTab;
  period: ReportPeriod;
  categoryId: string | null;
  accountId: string | null;
  /** Tipo exibido na aba Por categoria. */
  flow: FlowType;
  /** Período comparado na aba Comparar períodos. */
  compareTo: ReportPeriod;
};

type SearchParams = Record<string, string | string[] | undefined>;

const MIN_YEAR = 1900;
const MAX_YEAR = 2200;
/** Meses oferecidos para comparação com um mês. */
export const COMPARE_MONTH_OPTIONS = 24;
/** Meses na aba Evolução quando o período é um mês. */
export const EVOLUTION_MONTHS = 12;

const uuid = z.uuid();

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseYear(value: string | undefined): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= MIN_YEAR && year <= MAX_YEAR ? year : null;
}

function parseUuid(value: string | undefined): string | null {
  return value !== undefined && uuid.safeParse(value).success ? value : null;
}

function yearOf(month: MonthKey): number {
  return Number(month.slice(0, 4));
}

/** Período a partir de `ano` e `mes`. Sem nenhum dos dois, o mês atual. */
export function parsePeriod(params: SearchParams, currentMonth: MonthKey): ReportPeriod {
  const rawMonth = single(params.mes)?.trim() ?? "";
  const rawYear = single(params.ano)?.trim();

  const fullMonth = parseMonthKey(rawMonth);
  if (fullMonth) return { kind: "month", month: fullMonth };

  const year = parseYear(rawYear);
  if (year === null) return { kind: "month", month: currentMonth };
  if (/^(0[1-9]|1[0-2])$/.test(rawMonth)) {
    return { kind: "month", month: `${year}-${rawMonth}` as MonthKey };
  }
  return { kind: "year", year };
}

/** Período anterior equivalente: o mês anterior ou o ano anterior. */
export function previousPeriod(period: ReportPeriod): ReportPeriod {
  return period.kind === "month"
    ? { kind: "month", month: addMonths(period.month, -1) }
    : { kind: "year", year: period.year - 1 };
}

function parseCompare(value: string | undefined, period: ReportPeriod): ReportPeriod {
  if (period.kind === "month") {
    const month = parseMonthKey(value);
    if (month && month !== period.month) return { kind: "month", month };
  } else {
    const year = parseYear(value);
    if (year !== null && year !== period.year) return { kind: "year", year };
  }
  return previousPeriod(period);
}

export function parseReportFilters(params: SearchParams, currentMonth: MonthKey): ReportFilters {
  const tab = single(params.aba);
  const period = parsePeriod(params, currentMonth);
  return {
    tab: (REPORT_TABS as readonly string[]).includes(tab ?? "") ? (tab as ReportTab) : "mensal",
    period,
    categoryId: parseUuid(single(params.categoria)),
    accountId: parseUuid(single(params.conta)),
    flow: single(params.tipo) === "receita" ? "income" : "expense",
    compareTo: parseCompare(single(params.comparar), period),
  };
}

/** Os meses de um período, do mais antigo para o mais novo. */
export function periodMonths(period: ReportPeriod): MonthKey[] {
  if (period.kind === "month") return [period.month];
  return monthsEndingAt(`${period.year}-12` as MonthKey, 12);
}

/** Os 12 meses do ano do período (aba Mensal). */
export function yearMonths(period: ReportPeriod): MonthKey[] {
  const year = period.kind === "month" ? yearOf(period.month) : period.year;
  return periodMonths({ kind: "year", year });
}

/**
 * Meses da aba Evolução: os 12 meses até o mês escolhido ou, para um ano, os
 * meses do ano até o mês atual (o resto do ano ainda não aconteceu).
 */
export function evolutionMonths(period: ReportPeriod, currentMonth: MonthKey): MonthKey[] {
  if (period.kind === "month") return monthsEndingAt(period.month, EVOLUTION_MONTHS);
  const months = periodMonths(period);
  const untilNow = months.filter((month) => month <= currentMonth);
  return untilNow.length > 0 ? untilNow : months;
}

/** "dezembro de 2026" ou "2026". */
export function periodLabel(period: ReportPeriod): string {
  return period.kind === "month" ? formatMonthLong(period.month) : String(period.year);
}

/** Rótulo curto para colunas de tabela: "dez/26" ou "2026". */
export function periodShortLabel(period: ReportPeriod): string {
  return period.kind === "month"
    ? `${formatMonthShort(period.month)}/${period.month.slice(2, 4)}`
    : String(period.year);
}

/** Valor do período na URL de comparação ("2026-12" ou "2026"). */
export function periodValue(period: ReportPeriod): string {
  return period.kind === "month" ? period.month : String(period.year);
}

/** Opções de comparação: meses anteriores ou os outros anos disponíveis. */
export function compareOptions(period: ReportPeriod, years: readonly number[]): ReportPeriod[] {
  if (period.kind === "month") {
    return Array.from({ length: COMPARE_MONTH_OPTIONS }, (_, i) => ({
      kind: "month" as const,
      month: addMonths(period.month, -(i + 1)),
    }));
  }
  const others = new Set(years);
  others.add(period.year - 1);
  others.delete(period.year);
  return [...others].sort((a, b) => b - a).map((year) => ({ kind: "year" as const, year }));
}

/**
 * Anos oferecidos no filtro, do mais novo para o mais antigo: do primeiro ano
 * com dados até o ano atual (ou o último ano com dados, se for depois).
 */
export function availableYears(
  firstYear: number | null,
  lastYear: number | null,
  currentYear: number,
): number[] {
  const from = Math.min(firstYear ?? currentYear, currentYear);
  const to = Math.max(lastYear ?? currentYear, currentYear);
  return Array.from({ length: to - from + 1 }, (_, i) => to - i);
}

/** Endereço do relatório com os filtros, trocando o que vier em `changes`. */
export function reportHref(filters: ReportFilters, changes: Partial<ReportFilters> = {}): string {
  const next = { ...filters, ...changes };
  const query = new URLSearchParams();
  if (next.tab !== "mensal") query.set("aba", next.tab);
  if (next.period.kind === "month") {
    query.set("ano", next.period.month.slice(0, 4));
    query.set("mes", next.period.month.slice(5, 7));
  } else {
    query.set("ano", String(next.period.year));
    query.set("mes", "");
  }
  if (next.categoryId) query.set("categoria", next.categoryId);
  if (next.accountId) query.set("conta", next.accountId);
  if (next.tab === "categorias" && next.flow === "income") query.set("tipo", "receita");
  // Ao trocar o período, a comparação volta ao padrão (período anterior).
  const keepCompare = next.tab === "comparar" && changes.period === undefined;
  if (keepCompare) query.set("comparar", periodValue(next.compareTo));
  return `/relatorios?${query.toString()}`;
}
