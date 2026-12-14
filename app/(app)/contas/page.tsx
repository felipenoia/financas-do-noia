import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.accounts.label };

export default function AccountsPage() {
  return (
    <ComingSoonPage
      item={navItems.accounts}
      description="Suas contas bancárias e seus saldos."
      upcoming="Aqui você vai cadastrar suas contas bancárias e acompanhar o saldo de cada uma."
    />
  );
}
