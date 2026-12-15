import type { Metadata } from "next";
import { AuthHeading } from "@/components/shared/auth-heading";
import { resetPasswordAction } from "@/features/auth/actions";
import { ActionForm } from "@/components/shared/action-form";
import { PASSWORD_MIN_LENGTH } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Nova senha" };

// Aberta pelo link de recuperação, que cria a sessão. O proxy exige sessão aqui.
export default function NewPasswordPage() {
  return (
    <>
      <AuthHeading title="Criar nova senha" description="Escolha uma senha nova para sua conta." />
      <ActionForm
        action={resetPasswordAction}
        submitLabel="Salvar nova senha"
        pendingLabel="Salvando…"
        fields={[
          {
            name: "password",
            label: "Nova senha",
            type: "password",
            autoComplete: "new-password",
            hint: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
          },
          {
            name: "confirmPassword",
            label: "Repita a nova senha",
            type: "password",
            autoComplete: "new-password",
          },
        ]}
      />
    </>
  );
}
