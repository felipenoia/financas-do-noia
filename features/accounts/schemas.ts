import { z } from "@/lib/zod";
import { toIsoDate } from "@/lib/dates";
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

export const accountSchema = z.object({
  // Vazio cria uma conta nova; com id, edita (Fase 7).
  id: z
    .string()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.uuid().nullable()),
  name: z.string().trim().min(1, "Informe o nome da conta.").max(100, "Use até 100 caracteres."),
  bankName: z
    .string()
    .trim()
    .max(100, "Use até 100 caracteres.")
    .transform((value) => (value === "" ? null : value)),
  type: z.enum(ACCOUNT_TYPES, { message: "Escolha o tipo da conta." }),
  initialBalance: signedAmount,
  // DD/MM/AAAA no formulário (D-44); AAAA-MM-DD no banco.
  initialBalanceDate: z.string().transform((value, ctx) => {
    const iso = toIsoDate(value);
    if (iso === null) {
      ctx.addIssue({ code: "custom", message: "Informe uma data válida, como 31/12/2026." });
      return z.NEVER;
    }
    return iso;
  }),
});

export const accountIdSchema = z.uuid();
