import { z } from "@/lib/zod";

// Regras da seção 5: senha mínima de 8 caracteres; nome até 100 caracteres.
export const PASSWORD_MIN_LENGTH = 8;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Informe seu e-mail.")
  .max(254, "E-mail longo demais.")
  .pipe(z.email("Informe um e-mail válido."));

const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`)
  .max(72, "A senha pode ter no máximo 72 caracteres.");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Informe sua senha.").max(72, "Senha inválida."),
  next: z.string().max(2048).optional(),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Informe seu nome.").max(100, "Use até 100 caracteres."),
  email,
  password,
});

export const passwordResetRequestSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não conferem.",
    path: ["confirmPassword"],
  });
