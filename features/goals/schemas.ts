import { z } from "@/lib/zod";
import { amount, isoDate, optionalIsoDate } from "@/features/transactions/schemas";

// Metas financeiras (Fase 11): meta, aporte e retirada (R1, F2).

const DATE_MESSAGE = "Informe uma data válida, como 31/12/2026.";

const optionalId = z
  .string()
  .transform((value) => (value === "" ? null : value))
  .pipe(z.uuid().nullable());

export const goalSchema = z.object({
  // Vazio cria a meta; com id, edita.
  id: optionalId,
  name: z.string().trim().min(1, "Informe o nome da meta.").max(100, "Use até 100 caracteres."),
  // O valor desejado usa o campo "Valor" (amount), como os outros formulários.
  amount,
  deadline: optionalIsoDate(DATE_MESSAGE),
});

export const goalIdSchema = z.uuid();

export const CONTRIBUTION_KINDS = ["deposit", "withdrawal"] as const;
export type ContributionKind = (typeof CONTRIBUTION_KINDS)[number];

export const CONTRIBUTION_LABELS: Record<ContributionKind, string> = {
  deposit: "Aporte",
  withdrawal: "Retirada",
};

export const contributionSchema = z.object({
  id: optionalId,
  goalId: z.uuid({ message: "Meta não encontrada." }),
  kind: z.enum(CONTRIBUTION_KINDS, { message: "Escolha aporte ou retirada." }),
  amount,
  occurredOn: isoDate(DATE_MESSAGE),
  notes: z
    .string()
    .trim()
    .max(500, "Use até 500 caracteres.")
    .transform((value) => (value === "" ? null : value)),
});
