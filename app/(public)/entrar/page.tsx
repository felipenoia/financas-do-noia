import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { AuthHeading } from "@/components/shared/auth-heading";
import { signInAction } from "@/features/auth/actions";
import { ActionForm } from "@/components/shared/action-form";
import { CONFIRM_NOTICE } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Entrar" };

const linkClass = "font-medium text-income underline-offset-4 hover:underline";

export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <>
      <AuthHeading title="Entrar" description="Acesse sua conta para controlar seu dinheiro." />
      <Suspense>
        <SignInForm searchParams={searchParams} />
      </Suspense>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className={linkClass}>
          Criar conta
        </Link>
      </p>
    </>
  );
}

async function SignInForm({ searchParams }: Pick<PageProps<"/entrar">, "searchParams">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "";
  const invalidLink = params.erro === CONFIRM_NOTICE.invalidLink;
  const recoveryOtherBrowser = params.erro === CONFIRM_NOTICE.recoveryOtherBrowser;
  const emailConfirmed = params.aviso === CONFIRM_NOTICE.emailConfirmed;

  return (
    <div className="flex flex-col gap-4">
      {invalidLink ? (
        <FormMessage tone="error">
          Este link é inválido ou já expirou. Entre com sua senha ou peça um novo link.
        </FormMessage>
      ) : null}
      {recoveryOtherBrowser ? (
        <FormMessage tone="error">
          Não foi possível usar este link de nova senha. Abra-o no mesmo navegador em que fez o
          pedido, ou peça um novo link.
        </FormMessage>
      ) : null}
      {emailConfirmed ? (
        <FormMessage tone="success">Seu e-mail foi confirmado. Entre com sua senha.</FormMessage>
      ) : null}
      <ActionForm
        action={signInAction}
        hiddenFields={{ next }}
        submitLabel="Entrar"
        pendingLabel="Entrando…"
        fields={[
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
          { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
        ]}
        footer={
          <Link href="/recuperar-senha" className={`${linkClass} text-center text-sm`}>
            Esqueci minha senha
          </Link>
        }
      />
    </div>
  );
}
