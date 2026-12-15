import { z } from "@/lib/zod";
import { amount, isoDate } from "@/features/transactions/schemas";
import { MAX_AMOUNT_CENTS, parseAmountToCents } from "@/lib/money";

// Cartões de crédito (Fase 10): cadastro do cartão. Faturas, compras e
// pagamentos ficam em arquivos próprios.

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use até ${max} caracteres.`)
    .transform((value) => (value === "" ? null : value));

const day = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, `Informe o dia de ${label}, de 1 a 31.`)
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(1, `Informe o dia de ${label}, de 1 a 31.`)
        .max(31, `Informe o dia de ${label}, de 1 a 31.`),
    );

export const cardSchema = z.object({
  // Vazio cadastra um cartão novo; com id, edita.
  id: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.uuid().nullable()),
  name: z.string().trim().min(1, "Informe o nome do cartão.").max(100, "Use até 100 caracteres."),
  brand: optionalText(50),
  limit: z.string().transform((value, ctx) => {
    const cents = parseAmountToCents(value);
    if (cents === null || cents > MAX_AMOUNT_CENTS) {
      ctx.addIssue({ code: "custom", message: "Informe o limite, como 5.000,00." });
      return z.NEVER;
    }
    return cents;
  }),
  closingDay: day("fechamento"),
  dueDay: day("vencimento"),
  paymentAccountId: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.uuid({ message: "Escolha uma conta da lista." }).nullable()),
});

export const cardIdSchema = z.uuid();

// ---------------------------------------------------------------------------
// Compras, outros lançamentos, pagamentos e datas da fatura
// ---------------------------------------------------------------------------

const notes = z
  .string()
  .trim()
  .max(500, "Use até 500 caracteres.")
  .transform((value) => (value === "" ? null : value));

const DATE_MESSAGE = "Informe uma data válida, como 31/12/2026.";

export const MAX_INSTALLMENTS = 48;

export const purchaseSchema = z
  .object({
    // Vazio cria a compra; com id, altera (R6).
    id: z
      .string()
      .transform((value) => (value === "" ? null : value))
      .pipe(z.uuid().nullable()),
    cardId: z.uuid({ message: "Cartão não encontrado." }),
    amount,
    installments: z
      .string()
      .trim()
      .regex(/^\d{1,2}$/, `Informe de 1 a ${MAX_INSTALLMENTS} parcelas.`)
      .transform(Number)
      .pipe(
        z
          .number()
          .int()
          .min(1, `Informe de 1 a ${MAX_INSTALLMENTS} parcelas.`)
          .max(MAX_INSTALLMENTS, `Informe de 1 a ${MAX_INSTALLMENTS} parcelas.`),
      ),
    description: z.string().trim().max(200, "Use até 200 caracteres."),
    categoryId: z.uuid({ message: "Escolha uma categoria." }),
    purchaseDate: isoDate(DATE_MESSAGE),
    notes,
  })
  .refine((data) => data.amount >= data.installments, {
    message: "Cada parcela precisa ter pelo menos R$ 0,01.",
    path: ["amount"],
  });

export const CARD_ENTRY_KINDS = [
  "refund",
  "fee",
  "interest",
  "adjustment_debit",
  "adjustment_credit",
] as const;
export type CardEntryKind = (typeof CARD_ENTRY_KINDS)[number];

export const CARD_ENTRY_LABELS: Record<CardEntryKind, string> = {
  refund: "Estorno",
  fee: "Tarifa",
  interest: "Juros",
  adjustment_debit: "Ajuste a débito",
  adjustment_credit: "Ajuste a crédito",
};

/** Estorno, tarifa, juros ou ajuste (R2). Entram na fatura pela data. */
export const cardEntrySchema = z.object({
  id: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.uuid().nullable()),
  cardId: z.uuid({ message: "Cartão não encontrado." }),
  kind: z.enum(CARD_ENTRY_KINDS, { message: "Escolha o tipo do lançamento." }),
  amount,
  description: z.string().trim().max(200, "Use até 200 caracteres."),
  categoryId: z.uuid({ message: "Escolha uma categoria." }),
  postedOn: isoDate(DATE_MESSAGE),
  notes,
});

export const invoicePaymentSchema = z.object({
  invoiceId: z.uuid({ message: "Fatura não encontrada." }),
  accountId: z.uuid({ message: "Escolha a conta que pagou." }),
  amount,
  paidOn: isoDate(DATE_MESSAGE),
});

export const invoiceDatesSchema = z
  .object({
    invoiceId: z.uuid({ message: "Fatura não encontrada." }),
    closingDate: isoDate(DATE_MESSAGE),
    dueDate: isoDate(DATE_MESSAGE),
  })
  .refine((data) => data.closingDate < data.dueDate, {
    message: "O vencimento precisa ser depois do fechamento.",
    path: ["dueDate"],
  });
