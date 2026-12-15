import { z } from "zod";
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
