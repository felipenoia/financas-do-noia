import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/shared/auth-heading";
import { signUpAction } from "@/features/auth/actions";
import { ActionForm } from "@/components/shared/action-form";
import { PASSWORD_MIN_LENGTH } from "@/features/auth/schemas";

export const metadata: Metadata = { title: "Criar conta" };

export default function SignUpPage() {
  return (
    <>
      <AuthHeading title="Criar conta" description="Comece a organizar suas finanças." />
      <ActionForm
        action={signUpAction}
        hideOnSuccess
        submitLabel="Criar conta"
        pendingLabel="Criando conta…"
        fields={[
          { name: "fullName", label: "Nome", type: "text", autoComplete: "name" },
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
          {
            name: "password",
            label: "Senha",
            type: "password",
            autoComplete: "new-password",
            hint: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
          },
        ]}
      />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-income underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </>
  );
}
