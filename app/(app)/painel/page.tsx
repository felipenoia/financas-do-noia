import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.dashboard.label };

export default function DashboardPage() {
  return (
    <ComingSoonPage
      item={navItems.dashboard}
      description="Visão geral do seu dinheiro."
      upcoming="Aqui você verá saldo total, receitas, despesas e resultado do mês, gráficos, contas a pagar e a receber e as últimas movimentações."
    />
  );
}
