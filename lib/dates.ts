// Datas do app. O banco guarda datas sem hora ("AAAA-MM-DD"), então quase
// tudo aqui é aritmética de calendário sobre strings, sem depender do fuso do
// servidor. O único ponto que precisa de fuso é "hoje", que segue
// America/Sao_Paulo.

export const APP_TIME_ZONE = "America/Sao_Paulo";

/** Mês no formato "AAAA-MM", usado na URL do painel (?mes=2026-12). */
export type MonthKey = `${number}-${string}`;

const MONTH_KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// Limites só para recusar entradas absurdas na URL.
const MIN_YEAR = 1900;
const MAX_YEAR = 2200;

const todayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data de hoje em São Paulo, como "AAAA-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  return todayFormatter.format(now);
}

/** Mês atual em São Paulo, como "AAAA-MM". */
export function currentMonthKey(now: Date = new Date()): MonthKey {
  return todayIso(now).slice(0, 7) as MonthKey;
}

/** Valida um "AAAA-MM" vindo de fora (URL). Devolve null se for inválido. */
export function parseMonthKey(value: unknown): MonthKey | null {
  if (typeof value !== "string") return null;
  const match = MONTH_KEY_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  return value as MonthKey;
}

function splitMonthKey(key: MonthKey): { year: number; month: number } {
  return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
}

function toMonthKey(year: number, month: number): MonthKey {
  return `${year}-${String(month).padStart(2, "0")}` as MonthKey;
}

/** Soma (ou subtrai) meses de um "AAAA-MM". */
export function addMonths(key: MonthKey, amount: number): MonthKey {
  const { year, month } = splitMonthKey(key);
  const index = year * 12 + (month - 1) + amount;
  return toMonthKey(Math.floor(index / 12), (index % 12) + 1);
}

/** Primeiro dia do mês ("AAAA-MM-01"). */
export function monthStart(key: MonthKey): string {
  return `${key}-01`;
}

/**
 * Intervalo do mês para consultas: início inclusivo e fim exclusivo
 * (primeiro dia do mês seguinte). Evita calcular o último dia de cada mês.
 */
export function monthRange(key: MonthKey): { start: string; endExclusive: string } {
  return { start: monthStart(key), endExclusive: monthStart(addMonths(key, 1)) };
}

/** Lista de meses terminando em `last`, do mais antigo para o mais novo. */
export function monthsEndingAt(last: MonthKey, count: number): MonthKey[] {
  return Array.from({ length: count }, (_, i) => addMonths(last, i - (count - 1)));
}

/** "AAAA-MM-DD" → "AAAA-MM". */
export function monthKeyOf(isoDate: string): MonthKey {
  return isoDate.slice(0, 7) as MonthKey;
}

// Datas sem hora são formatadas em UTC para o dia nunca "voltar" por fuso.
const monthLongFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});
const monthShortFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  month: "short",
});

function monthKeyToUtcDate(key: MonthKey): Date {
  const { year, month } = splitMonthKey(key);
  return new Date(Date.UTC(year, month - 1, 1));
}

/** "2026-12" → "dezembro de 2026". */
export function formatMonthLong(key: MonthKey): string {
  return monthLongFormatter.format(monthKeyToUtcDate(key));
}

/** "2026-12" → "dez". Usado nos eixos dos gráficos. */
export function formatMonthShort(key: MonthKey): string {
  return monthShortFormatter.format(monthKeyToUtcDate(key)).replace(".", "");
}

/** "2026-12-05" → "05/12/2026" (formato DD/MM/AAAA). */
export function formatDate(isoDate: string): string {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) throw new RangeError(`Data inválida: ${isoDate}`);
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** "dezembro de 2026" → "Dezembro de 2026" (só a primeira letra). */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

/** Confere se é uma data real no formato "AAAA-MM-DD" (recusa 2026-02-30). */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const BR_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/**
 * Converte a data digitada no formulário para "AAAA-MM-DD". Aceita
 * DD/MM/AAAA (formato do app) e também AAAA-MM-DD. Devolve null se não for
 * uma data real.
 */
export function toIsoDate(value: string): string | null {
  const text = value.trim();
  const br = BR_DATE_PATTERN.exec(text);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : text;
  return isIsoDate(iso) ? iso : null;
}

/** Máscara de digitação: mantém só dígitos e insere as barras (DD/MM/AAAA). */
export function maskBrDate(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}
