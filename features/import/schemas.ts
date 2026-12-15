import { z } from "@/lib/zod";
import { isIsoDate } from "@/lib/dates";
import { MAX_AMOUNT_CENTS } from "@/lib/money";
import { MAX_DESCRIPTION_LENGTH } from "./normalize";

/** Tamanho máximo do arquivo de extrato (decisão T3: 4 MB, envio direto). */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** Máximo de movimentações por importação (planejamento, seção 7). */
export const MAX_IMPORT_ROWS = 5000;

const columnIndex = z.number().int().min(0).max(200);

export const csvMappingSchema = z.discriminatedUnion("amountMode", [
  z.object({
    amountMode: z.literal("single"),
    headerRow: z.number().int().min(-1).max(50),
    date: columnIndex,
    description: columnIndex,
    amount: columnIndex,
  }),
  z.object({
    amountMode: z.literal("split"),
    headerRow: z.number().int().min(-1).max(50),
    date: columnIndex,
    description: columnIndex,
    credit: columnIndex,
    debit: columnIndex,
  }),
]);

const importRowSchema = z.object({
  date: z.string().refine(isIsoDate, "Data inválida."),
  amountCents: z
    .number()
    .int()
    .refine((value) => value !== 0 && Math.abs(value) <= MAX_AMOUNT_CENTS, "Valor inválido."),
  description: z
    .string()
    .trim()
    .min(1, "Informe a descrição.")
    .max(MAX_DESCRIPTION_LENGTH, `Use até ${MAX_DESCRIPTION_LENGTH} caracteres.`),
  categoryId: z.uuid({ message: "Escolha a categoria." }),
  externalId: z.string().min(1).max(255).nullable(),
});

/** Confirmação da importação: tudo é validado de novo no servidor. */
export const confirmImportSchema = z
  .object({
    accountId: z.uuid(),
    fileName: z.string().trim().min(1).max(255),
    fileType: z.enum(["ofx", "csv"]),
    fileSha256: z.string().regex(/^[0-9a-f]{64}$/),
    rowsTotal: z.number().int().min(1).max(100_000),
    mapping: csvMappingSchema.nullable(),
    rows: z.array(importRowSchema).min(1).max(MAX_IMPORT_ROWS),
  })
  .refine((data) => data.rowsTotal >= data.rows.length, { message: "Total de linhas inválido." });

export type ConfirmImportInput = z.input<typeof confirmImportSchema>;

/** Preferências gravadas no perfil: mapeamento de CSV por conta. */
export const csvPreferencesSchema = z.record(z.string(), csvMappingSchema);

const cardImportRowSchema = z
  .object({
    action: z.enum(["purchase", "refund"]),
    /** Valor positivo (na parcela, o valor dela). */
    amountCents: z
      .number()
      .int()
      .refine((value) => value > 0 && value <= MAX_AMOUNT_CENTS, "Valor inválido."),
    date: z.string().refine(isIsoDate, "Data inválida."),
    description: z
      .string()
      .trim()
      .min(1, "Informe a descrição.")
      .max(MAX_DESCRIPTION_LENGTH, `Use até ${MAX_DESCRIPTION_LENGTH} caracteres.`),
    /** Vazio só na parcela de compra que já existe: ela usa a categoria da compra. */
    categoryId: z.uuid({ message: "Escolha a categoria." }).nullable(),
    externalId: z.string().min(1).max(255).nullable(),
    installmentNumber: z.number().int().min(1).max(48).nullable(),
    installmentCount: z.number().int().min(2).max(48).nullable(),
    purchaseId: z.uuid().nullable(),
  })
  .refine(
    (row) =>
      (row.installmentNumber === null) === (row.installmentCount === null) &&
      (row.installmentNumber === null ||
        row.installmentCount === null ||
        row.installmentNumber <= row.installmentCount) &&
      (row.action === "purchase" || (row.installmentNumber === null && row.purchaseId === null)),
    { message: "Parcela inválida." },
  )
  .refine((row) => row.purchaseId !== null || row.categoryId !== null, {
    message: "Escolha a categoria.",
    path: ["categoryId"],
  });

/** Confirmação da importação de extrato de cartão (Fase 10). */
export const confirmCardImportSchema = z
  .object({
    cardId: z.uuid(),
    invoiceMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    fileName: z.string().trim().min(1).max(255),
    fileType: z.enum(["ofx", "csv"]),
    fileSha256: z.string().regex(/^[0-9a-f]{64}$/),
    rowsTotal: z.number().int().min(1).max(100_000),
    mapping: csvMappingSchema.nullable(),
    rows: z.array(cardImportRowSchema).min(1).max(MAX_IMPORT_ROWS),
  })
  .refine((data) => data.rowsTotal >= data.rows.length, { message: "Total de linhas inválido." });

export type ConfirmCardImportInput = z.input<typeof confirmCardImportSchema>;
