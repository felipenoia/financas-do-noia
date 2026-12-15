import { z } from "@/lib/zod";
import { toIsoDate } from "@/lib/dates";
import { MAX_AMOUNT_CENTS, parseAmountToCents } from "@/lib/money";

// Validação de receitas e despesas, usada no servidor (Server Actions).
// O banco repete as regras essenciais em constraints e gatilhos (R8).

export const flowTypes = ["expense", "income"] as const;
export type FlowType = (typeof flowTypes)[number];

// Datas chegam em DD/MM/AAAA (D-44) e saem como AAAA-MM-DD para o banco.
export const isoDate = (message: string) =>
  z.string().transform((value, ctx) => {
    const iso = toIsoDate(value);
    if (iso === null) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return iso;
  });

export const optionalIsoDate = (message: string) =>
  z.string().transform((value, ctx) => {
    if (value.trim() === "") return null;
    const iso = toIsoDate(value);
    if (iso === null) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return iso;
  });

export const amount = z
  .string()
  .transform((value, ctx) => {
    const cents = parseAmountToCents(value);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "Informe um valor válido, como 1.250,00." });
      return z.NEVER;
    }
    return cents;
  })
  .refine((cents) => cents > 0, { message: "O valor precisa ser maior que zero." })
  .refine((cents) => cents <= MAX_AMOUNT_CENTS, { message: "Valor alto demais." });

export const transactionSchema = z
  .object({
    id: z
      .string()
      .transform((value) => (value === "" ? null : value))
      .pipe(z.uuid().nullable()),
    type: z.enum(flowTypes, { message: "Escolha despesa ou receita." }),
    amount,
    // Descrição vazia vira o nome da categoria (lançamento rápido).
    description: z.string().trim().max(200, "Use até 200 caracteres."),
    categoryId: z.uuid({ message: "Escolha uma categoria." }),
    accountId: z.uuid({ message: "Escolha uma conta." }),
    occurredOn: isoDate("Informe uma data válida, como 31/12/2026."),
    status: z.enum(["paid", "pending"], { message: "Escolha pago ou pendente." }),
    dueOn: optionalIsoDate("Informe um vencimento válido, como 31/12/2026."),
    paidOn: optionalIsoDate("Informe uma data válida, como 31/12/2026."),
    notes: z
      .string()
      .trim()
      .max(500, "Use até 500 caracteres.")
      .transform((value) => (value === "" ? null : value)),
  })
  .transform((data) => ({
    ...data,
    // P3: paid_on existe exatamente quando está pago. Sem data informada,
    // o pagamento é na data da movimentação.
    paidOn: data.status === "paid" ? (data.paidOn ?? data.occurredOn) : null,
  }));

export type TransactionInput = z.output<typeof transactionSchema>;

/** Descrição usada quando a transferência é registrada sem descrição. */
export const DEFAULT_TRANSFER_DESCRIPTION = "Transferência";

// Transferência entre contas do próprio usuário (Fase 7). É uma única linha
// em transactions, sempre paga na própria data: não entra em receitas nem
// despesas e muda o saldo das duas contas (R8).
export const transferSchema = z
  .object({
    id: z
      .string()
      .transform((value) => (value === "" ? null : value))
      .pipe(z.uuid().nullable()),
    amount,
    description: z
      .string()
      .trim()
      .max(200, "Use até 200 caracteres.")
      .transform((value) => (value === "" ? DEFAULT_TRANSFER_DESCRIPTION : value)),
    accountId: z.uuid({ message: "Escolha a conta de origem." }),
    destinationAccountId: z.uuid({ message: "Escolha a conta de destino." }),
    occurredOn: isoDate("Informe uma data válida, como 31/12/2026."),
    notes: z
      .string()
      .trim()
      .max(500, "Use até 500 caracteres.")
      .transform((value) => (value === "" ? null : value)),
  })
  .refine((data) => data.accountId !== data.destinationAccountId, {
    message: "Escolha contas diferentes para origem e destino.",
    path: ["destinationAccountId"],
  });

export type TransferInput = z.output<typeof transferSchema>;

export const transactionIdSchema = z.uuid();
