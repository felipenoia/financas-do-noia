import { z } from "@/lib/zod";

/** Palavra que a pessoa digita para confirmar a exclusão (F4). */
export const DELETE_CONFIRMATION_WORD = "EXCLUIR";

export const deleteAccountSchema = z.object({
  accountPassword: z.string().min(1, "Informe sua senha atual.").max(72, "Senha inválida."),
  confirmation: z
    .string()
    .trim()
    .refine((value) => value === DELETE_CONFIRMATION_WORD, {
      message: `Digite ${DELETE_CONFIRMATION_WORD}, em letras maiúsculas, para confirmar.`,
    }),
});
