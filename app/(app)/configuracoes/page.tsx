import { ChevronRight, Download, LogOut } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { ActionForm } from "@/components/shared/action-form";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { deleteAccountAction } from "@/features/account/actions";
import { DELETE_CONFIRMATION_WORD } from "@/features/account/schemas";
import { PASSWORD_MIN_LENGTH } from "@/features/auth/schemas";
import {
  changePasswordAction,
  signOutEverywhereAction,
  updateProfileAction,
} from "@/features/profile/actions";
import { getMyProfile } from "@/features/profile/queries";

export const metadata: Metadata = { title: navItems.settings.label };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title={navItems.settings.label}
        description="Seus dados, sua senha, suas categorias, suas sessões e sua conta."
      />
      <div className="grid max-w-2xl gap-6">
        <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
          <ProfileSection />
        </Suspense>

        <SectionCard title="Organização" description="Como suas movimentações são classificadas.">
          <nav aria-label="Organização" className="-mx-2 flex flex-col">
            <SettingsLink href="/configuracoes/categorias" label="Categorias" />
            <SettingsLink href="/contas" label="Contas" />
          </nav>
        </SectionCard>

        <SectionCard title="Senha" description="Para trocar, confirme sua senha atual.">
          <ActionForm
            action={changePasswordAction}
            submitLabel="Alterar senha"
            pendingLabel="Alterando…"
            fields={[
              {
                name: "currentPassword",
                label: "Senha atual",
                type: "password",
                autoComplete: "current-password",
              },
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
        </SectionCard>

        <SectionCard
          title="Sessões"
          description="Encerra o acesso em todos os aparelhos onde você entrou, inclusive este."
        >
          <form action={signOutEverywhereAction}>
            <Button type="submit" variant="destructive" size="lg" className="h-11 px-4">
              <LogOut aria-hidden="true" />
              Sair de todos os aparelhos
            </Button>
          </form>
        </SectionCard>

        <SectionCard
          title="Exportar meus dados"
          description="Uma cópia de tudo o que você registrou, para guardar ou levar para outra ferramenta."
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <ExportLink
              href="/configuracoes/exportar/json"
              label="Tudo (JSON)"
              hint="Contas, movimentações, cartões, faturas, importações e metas."
            />
            <ExportLink
              href="/configuracoes/exportar/csv"
              label="Movimentações (CSV)"
              hint="Planilha que abre no Excel e no Google Planilhas."
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Excluir minha conta"
          description="Apaga de forma definitiva a sua conta e todos os seus dados: contas, movimentações, cartões, importações e metas. Não é possível desfazer."
        >
          <p className="mb-4 text-sm text-muted-foreground">
            Antes, se quiser, baixe uma cópia em “Exportar meus dados”. Para confirmar, informe sua
            senha atual e digite {DELETE_CONFIRMATION_WORD}.
          </p>
          <ActionForm
            action={deleteAccountAction}
            destructive
            submitLabel="Excluir minha conta"
            pendingLabel="Excluindo…"
            fields={[
              {
                name: "accountPassword",
                label: "Senha atual",
                type: "password",
                autoComplete: "current-password",
              },
              {
                name: "confirmation",
                label: `Digite ${DELETE_CONFIRMATION_WORD} para confirmar`,
                type: "text",
                autoComplete: "off",
              },
            ]}
          />
        </SectionCard>
      </div>
    </>
  );
}

async function ProfileSection() {
  const profile = await getMyProfile();
  return (
    <SectionCard
      title="Perfil"
      description={profile?.email ? `E-mail: ${profile.email}` : undefined}
    >
      <ActionForm
        action={updateProfileAction}
        submitLabel="Salvar"
        pendingLabel="Salvando…"
        defaultValues={{ fullName: profile?.fullName ?? "" }}
        fields={[{ name: "fullName", label: "Nome", type: "text", autoComplete: "name" }]}
      />
    </SectionCard>
  );
}

function SettingsLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between rounded-lg px-2 py-2.5 text-sm font-medium outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

function ExportLink({ href, label, hint }: { href: string; label: string; hint: string }) {
  return (
    // Link comum (não o do Next.js): o servidor responde com um arquivo para baixar.
    <a
      href={href}
      download
      className="flex flex-1 items-start gap-3 rounded-xl border px-3 py-3 text-sm outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Download className="mt-0.5 size-4 shrink-0 text-income" aria-hidden="true" />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{hint}</span>
      </span>
    </a>
  );
}
