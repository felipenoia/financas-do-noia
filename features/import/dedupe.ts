import { normalizeDescription, type StatementRow } from "./normalize";

// Detecção de duplicidade (planejamento, seção 7) e sugestão de categoria.
// Funções puras: recebem o que já existe na conta e classificam cada linha.

/** Movimentação já gravada na conta, do ponto de vista dessa conta. */
export type ExistingMovement = {
  id: string;
  date: string;
  /** Centavos com sinal: positivo entrou na conta, negativo saiu. */
  signedCents: number;
  description: string;
  externalId: string | null;
};

export type DuplicateMatch =
  | { level: "certain" }
  | { level: "probable" | "possible"; match: { date: string; description: string } };

/** Diferença em dias entre duas datas AAAA-MM-DD. */
function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

/**
 * Classifica cada linha:
 * - certa: mesmo identificador do banco (FITID) já importado nesta conta;
 * - provável: mesma data, valor e descrição normalizada;
 * - possível: mesmo valor em até 2 dias, com outra descrição (ex.: lançada à mão).
 */
export function findDuplicates(
  rows: StatementRow[],
  existing: ExistingMovement[],
): (DuplicateMatch | null)[] {
  const externalIds = new Set(
    existing.flatMap((item) => (item.externalId ? [item.externalId] : [])),
  );
  const normalized = existing.map((item) => ({
    ...item,
    key: normalizeDescription(item.description),
  }));

  return rows.map((row) => {
    if (row.externalId && externalIds.has(row.externalId)) return { level: "certain" };
    const key = normalizeDescription(row.description);
    const sameAmount = normalized.filter((item) => item.signedCents === row.amountCents);
    const probable = sameAmount.find((item) => item.date === row.date && item.key === key);
    if (probable) {
      return {
        level: "probable",
        match: { date: probable.date, description: probable.description },
      };
    }
    const possible = sameAmount.find((item) => daysBetween(item.date, row.date) <= 2);
    if (possible) {
      return {
        level: "possible",
        match: { date: possible.date, description: possible.description },
      };
    }
    return null;
  });
}

export type CategorizedHistory = {
  description: string;
  categoryId: string;
  kind: "income" | "expense";
};

/** Primeiras palavras da descrição normalizada, para achar descrições parecidas. */
function prefixKey(key: string): string {
  return key.split(" ").slice(0, 3).join(" ");
}

/**
 * Sugere a categoria que o usuário já usou numa descrição igual (ou com as
 * mesmas três primeiras palavras), do mesmo tipo. Sem histórico, nenhuma.
 * O histórico vem do mais recente para o mais antigo.
 */
export function suggestCategories(
  rows: StatementRow[],
  history: CategorizedHistory[],
): (string | null)[] {
  const exact = new Map<string, string>();
  const prefix = new Map<string, string>();
  for (const item of history) {
    const key = normalizeDescription(item.description);
    if (key === "") continue;
    const exactKey = `${item.kind}|${key}`;
    const prefixKeyValue = `${item.kind}|${prefixKey(key)}`;
    if (!exact.has(exactKey)) exact.set(exactKey, item.categoryId);
    if (!prefix.has(prefixKeyValue)) prefix.set(prefixKeyValue, item.categoryId);
  }
  return rows.map((row) => {
    const kind = row.amountCents > 0 ? "income" : "expense";
    const key = normalizeDescription(row.description);
    if (key === "") return null;
    return exact.get(`${kind}|${key}`) ?? prefix.get(`${kind}|${prefixKey(key)}`) ?? null;
  });
}
