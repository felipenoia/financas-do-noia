import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.reports.label };

export default function ReportsPage() {
  return (
    <ComingSoonPage
      item={navItems.reports}
      description="Análises por período, categoria e conta."
      upcoming="Aqui você verá relatórios mensais, despesas por categoria, evolução financeira e comparação entre períodos."
    />
  );
}
