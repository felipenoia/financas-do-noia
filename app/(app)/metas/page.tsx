import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.goals.label };

export default function GoalsPage() {
  return (
    <ComingSoonPage
      item={navItems.goals}
      description="Seus objetivos de economia."
      upcoming="Aqui você vai criar metas de economia, registrar aportes e acompanhar o progresso."
    />
  );
}
