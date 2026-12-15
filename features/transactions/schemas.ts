import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { MAX_AMOUNT_CENTS, parseAmountToCents } from "@/lib/money";

// Validação de receitas e despesas, usada no servidor (Server Actions).
// O banco repete as regras essenciais em constraints e gatilhos (R8).

export const flowTypes = ["expense", "income"] as const;
export type FlowType = (typeof flowTypes)[number];

const isoDate = (message: string) => z.string().trim().refine(isIsoDate, { message });

const optionalIsoDate = (message: string) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || isIsoDate(value), { message });

const amount = z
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
    occurredOn: isoDate("Informe uma data válida."),
    status: z.enum(["paid", "pending"], { message: "Escolha pago ou pendente." }),
    dueOn: optionalIsoDate("Informe um vencimento válido."),
    paidOn: optionalIsoDate("Informe uma data de pagamento válida."),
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

export const transactionIdSchema = z.uuid();
