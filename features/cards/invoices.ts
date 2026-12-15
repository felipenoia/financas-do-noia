import type { MonthKey } from "@/lib/dates";

// Situação e rótulos das faturas (F1). Funções puras.

export const INVOICE_STATUSES = [
  "open",
  "closed",
  "partially_paid",
  "paid",
  "overdue",
  "carried",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  open: "Aberta",
  closed: "Fechada",
  partially_paid: "Parcialmente paga",
  paid: "Paga",
  overdue: "Vencida",
  carried: "Saldo levado para a próxima",
};

export function asInvoiceStatus(value: string | null): InvoiceStatus {
  return (INVOICE_STATUSES as readonly string[]).includes(value ?? "")
    ? (value as InvoiceStatus)
    : "open";
}

export type InvoiceSummary = {
  /** Null quando a fatura ainda não existe (nenhum lançamento nela). */
  id: string | null;
  referenceMonth: MonthKey;
  closingDate: string;
  dueDate: string;
  chargesCents: number;
  paymentsCents: number;
  previousBalanceCents: number;
  totalDueCents: number;
  openCents: number;
  status: InvoiceStatus;
};

/** "1/3" para parcelas de compras parceladas; vazio para compra à vista. */
export function installmentLabel(number: number | null, count: number | null): string {
  if (number === null || count === null || count <= 1) return "";
  return `${number}/${count}`;
}

/**
 * A fatura de um mês que ainda não foi gravada (nenhum lançamento nela).
 * Repete as contas da view invoice_totals (F1) com lançamentos e pagamentos
 * zerados: o saldo anterior vem das faturas gravadas antes dela, e o valor em
 * aberto considera todos os pagamentos já feitos no cartão.
 */
export function virtualInvoice(
  stored: readonly InvoiceSummary[],
  month: MonthKey,
  dates: { closingDate: string; dueDate: string },
  today: string,
): InvoiceSummary {
  const before = stored.filter((invoice) => invoice.referenceMonth < month);
  const chargedBefore = before.reduce((sum, invoice) => sum + invoice.chargesCents, 0);
  const paidBefore = before.reduce((sum, invoice) => sum + invoice.paymentsCents, 0);
  const paidAll = stored.reduce((sum, invoice) => sum + invoice.paymentsCents, 0);
  const openCents = Math.max(0, chargedBefore - paidAll);
  const previousBalanceCents = chargedBefore - paidBefore;
  const status: InvoiceStatus =
    dates.closingDate > today ? "open" : openCents === 0 ? "paid" : "closed";
  return {
    id: null,
    referenceMonth: month,
    closingDate: dates.closingDate,
    dueDate: dates.dueDate,
    chargesCents: 0,
    paymentsCents: 0,
    previousBalanceCents,
    totalDueCents: previousBalanceCents,
    openCents,
    status,
  };
}
