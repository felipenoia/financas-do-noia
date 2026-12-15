import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { ActionForm } from "@/components/shared/action-form";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
        description="Seus dados, sua senha e suas sessões. Categorias, contas e preferências chegam nas próximas etapas."
      />
      <div className="grid max-w-2xl gap-6">
        <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
          <ProfileSection />
        </Suspense>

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
