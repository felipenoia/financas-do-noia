import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { MAX_AMOUNT_CENTS, parseAmountToCents } from "@/lib/money";

export const ACCOUNT_TYPES = ["checking", "savings", "wallet", "investment", "other"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  wallet: "Carteira (dinheiro)",
  investment: "Investimento",
  other: "Outra",
};

// Saldo inicial pode ser negativo (conta que começa no cheque especial).
const signedAmount = z.string().transform((value, ctx) => {
  const trimmed = value.trim();
  const negative = trimmed.startsWith("-");
  const cents = parseAmountToCents(negative ? trimmed.slice(1) : trimmed);
  if (cents === null || cents > MAX_AMOUNT_CENTS) {
    ctx.addIssue({ code: "custom", message: "Informe um valor válido, como 1.250,00." });
    return z.NEVER;
  }
  return negative ? -cents : cents;
});

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome da conta.").max(100, "Use até 100 caracteres."),
  bankName: z
    .string()
    .trim()
    .max(100, "Use até 100 caracteres.")
    .transform((value) => (value === "" ? null : value)),
  type: z.enum(ACCOUNT_TYPES, { message: "Escolha o tipo da conta." }),
  initialBalance: signedAmount,
  initialBalanceDate: z.string().trim().refine(isIsoDate, { message: "Informe uma data válida." }),
});
