import { cleanDescription, normalizeDescription, type StatementRow } from "./normalize";

// Extrato de cartão (Fase 10, R3): classifica cada linha do arquivo antes de
// qualquer gravação. Funções puras, cobertas por testes unitários.

/** Parcela lida na descrição: "LOJA X 03/10", "LOJA X PARC 3/10", "LOJA X 3 DE 10". */
export type InstallmentInfo = { number: number; count: number; base: string };

const INSTALLMENT_PATTERN =
  /^(.*?)[\s\-–]*(?:parc(?:ela)?\.?\s*)?\b(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*\)?\s*$/i;

export function parseInstallment(description: string): InstallmentInfo | null {
  const match = INSTALLMENT_PATTERN.exec(description.trim());
  if (!match) return null;
  const number = Number(match[2]);
  const count = Number(match[3]);
  const base = cleanDescription((match[1] ?? "").replace(/[\s\-–(]+$/, ""));
  if (count < 2 || count > 48 || number < 1 || number > count || base === "") return null;
  return { number, count, base };
}

const PAYMENT_PATTERN = /\b(pagamento|pagto|pgto)\b/i;

/** "PAGAMENTO RECEBIDO", "PAGTO FATURA"…: o pagamento é registrado pela conta (R3). */
export function isInvoicePaymentLine(description: string): boolean {
  return PAYMENT_PATTERN.test(normalizeDescription(description));
}

/**
 * Sinal das compras no arquivo. Cada banco usa um: no OFX de cartão as compras
 * costumam vir negativas; em muitos CSVs, positivas. Num extrato de cartão a
 * maioria das linhas é compra, então o sinal mais comum (fora pagamentos) vence.
 */
export function chargesAreNegative(rows: readonly StatementRow[]): boolean {
  let negative = 0;
  let positive = 0;
  for (const row of rows) {
    if (isInvoicePaymentLine(row.description)) continue;
    if (row.amountCents < 0) negative += 1;
    else positive += 1;
  }
  return negative >= positive;
}

/** Compra já gravada no cartão, com as parcelas que existem. */
export type KnownPurchase = {
  id: string;
  description: string;
  installmentCount: number;
  installments: { number: number; amountCents: number }[];
};

/** Lançamento já gravado no cartão, para achar compra à vista repetida. */
export type KnownCardLine = {
  date: string;
  amountCents: number;
  description: string;
};

export type CardRowAction =
  /** Compra (à vista ou parcela de compra nova). */
  | { kind: "purchase" }
  /** Parcela de compra conhecida que já existe: só liga ao extrato. */
  | { kind: "link"; purchaseId: string; purchaseDescription: string }
  /** Parcela anterior às conhecidas: completa a mesma compra (P5). */
  | { kind: "complete"; purchaseId: string; purchaseDescription: string }
  /** Crédito que não é pagamento: estorno. */
  | { kind: "refund" }
  /** Pagamento da fatura: não é importado como lançamento do cartão. */
  | { kind: "payment" };

export type CardRowCheck =
  | { level: "certain" }
  /** Parecida com um lançamento (date preenchida) ou com uma compra parcelada (date vazia). */
  | { level: "possible"; match: { date: string; description: string } };

export type ClassifiedCardRow = {
  /** Valor da linha do ponto de vista da fatura: positivo aumenta, negativo reduz. */
  chargeCents: number;
  installment: InstallmentInfo | null;
  action: CardRowAction;
  duplicate: CardRowCheck | null;
};

function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

function firstWords(text: string, count = 3): string {
  return normalizeDescription(text).split(" ").slice(0, count).join(" ");
}

/** Descrições "parecidas": mesmas três primeiras palavras, ou uma contém a outra. */
export function similarDescriptions(a: string, b: string): boolean {
  const left = normalizeDescription(a);
  const right = normalizeDescription(b);
  if (left === "" || right === "") return false;
  return firstWords(a) === firstWords(b) || left.includes(right) || right.includes(left);
}

/**
 * Checagem 3 de R3: a compra do cartão com o mesmo número de parcelas, valor de
 * parcela com até 1 centavo de diferença e descrição parecida.
 */
export function findKnownPurchase(
  installment: InstallmentInfo,
  amountCents: number,
  purchases: readonly KnownPurchase[],
): KnownPurchase | null {
  return (
    purchases.find(
      (purchase) =>
        purchase.installmentCount === installment.count &&
        purchase.installments.some((item) => Math.abs(item.amountCents - amountCents) <= 1) &&
        similarDescriptions(purchase.description, installment.base),
    ) ?? null
  );
}

/**
 * Classifica as linhas do extrato de um cartão (R3, na ordem do planejamento):
 * identificador já importado; parcela de compra conhecida (liga ou completa);
 * compra à vista parecida com um lançamento do cartão (possível duplicata);
 * créditos viram estornos; pagamentos da fatura ficam de fora.
 */
export function classifyCardRows(
  rows: readonly StatementRow[],
  context: {
    externalIds: ReadonlySet<string>;
    purchases: readonly KnownPurchase[];
    lines: readonly KnownCardLine[];
  },
): ClassifiedCardRow[] {
  const negative = chargesAreNegative(rows);
  return rows.map((row) => {
    const chargeCents = negative ? -row.amountCents : row.amountCents;
    const duplicate: CardRowCheck | null =
      row.externalId && context.externalIds.has(row.externalId) ? { level: "certain" } : null;

    if (chargeCents < 0) {
      const action: CardRowAction = isInvoicePaymentLine(row.description)
        ? { kind: "payment" }
        : { kind: "refund" };
      return { chargeCents, installment: null, action, duplicate };
    }

    const installment = parseInstallment(row.description);
    if (installment) {
      const known = findKnownPurchase(installment, chargeCents, context.purchases);
      if (known) {
        const numbers = known.installments.map((item) => item.number);
        const exists = numbers.includes(installment.number);
        const first = Math.min(...numbers);
        if (exists || installment.number < first) {
          return {
            chargeCents,
            installment,
            action: {
              kind: exists ? "link" : "complete",
              purchaseId: known.id,
              purchaseDescription: known.description,
            },
            duplicate,
          };
        }
      }
      // Mesma quantidade e valor de parcela, mas outra descrição (lançada à mão).
      const lookalike = context.purchases.find(
        (purchase) =>
          purchase.installmentCount === installment.count &&
          purchase.installments.some((item) => Math.abs(item.amountCents - chargeCents) <= 1),
      );
      return {
        chargeCents,
        installment,
        action: { kind: "purchase" },
        duplicate:
          duplicate ??
          (lookalike
            ? {
                level: "possible",
                match: { date: "", description: lookalike.description },
              }
            : null),
      };
    }

    let possible: CardRowCheck | null = null;
    if (!duplicate) {
      const match = context.lines.find(
        (line) => line.amountCents === chargeCents && daysBetween(line.date, row.date) <= 2,
      );
      if (match) {
        possible = {
          level: "possible",
          match: { date: match.date, description: match.description },
        };
      }
    }
    return {
      chargeCents,
      installment: null,
      action: { kind: "purchase" },
      duplicate: duplicate ?? possible,
    };
  });
}
