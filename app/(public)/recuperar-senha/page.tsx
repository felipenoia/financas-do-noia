import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/shared/auth-heading";
import { requestPasswordResetAction } from "@/features/auth/actions";
import { ActionForm } from "@/components/shared/action-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function PasswordRecoveryPage() {
  return (
    <>
      <AuthHeading
        title="Recuperar senha"
        description="Informe seu e-mail e enviaremos um link para criar uma nova senha."
      />
      <ActionForm
        action={requestPasswordResetAction}
        hideOnSuccess
        submitLabel="Enviar link"
        pendingLabel="Enviando…"
        fields={[{ name: "email", label: "E-mail", type: "email", autoComplete: "email" }]}
      />
      <p className="mt-6 text-center text-sm">
        <Link href="/entrar" className="font-medium text-income underline-offset-4 hover:underline">
          Voltar para o login
        </Link>
      </p>
    </>
  );
}
