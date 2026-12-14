import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.settings.label };

export default function SettingsPage() {
  return (
    <ComingSoonPage
      item={navItems.settings}
      description="Perfil, categorias e preferências."
      upcoming="Aqui você vai alterar seus dados, senha, categorias, contas e preferências."
    />
  );
}
