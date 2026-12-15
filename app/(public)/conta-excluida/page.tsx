import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/shared/auth-heading";

export const metadata: Metadata = { title: "Conta excluída" };

// Destino depois da exclusão de conta (F4). Página pública: não há mais sessão.
export default function AccountDeletedPage() {
  return (
    <>
      <AuthHeading
        title="Conta excluída"
        description="Sua conta e todos os seus dados financeiros foram apagados do Finanças do Noia."
      />
      <p className="text-sm text-muted-foreground">
        Se quiser voltar, é só criar uma conta nova. Cópias de segurança do banco de dados podem
        manter os dados por um período limitado, conforme a política de privacidade.
      </p>
      <p className="mt-6 text-center text-sm">
        <Link
          href="/cadastro"
          className="font-medium text-income underline-offset-4 hover:underline"
        >
          Criar uma conta nova
        </Link>
      </p>
    </>
  );
}
