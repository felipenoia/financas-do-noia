import { z } from "@/lib/zod";
import { PASSWORD_MIN_LENGTH } from "@/features/auth/schemas";

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Informe seu nome.").max(100, "Use até 100 caracteres."),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe sua senha atual.").max(72, "Senha inválida."),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
      .max(72, "A senha pode ter no máximo 72 caracteres."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem.",
    path: ["confirmPassword"],
  });
