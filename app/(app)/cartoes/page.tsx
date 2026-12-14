import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.cards.label };

export default function CardsPage() {
  return (
    <ComingSoonPage
      item={navItems.cards}
      description="Cartões de crédito, compras e faturas."
      upcoming="Aqui você vai cadastrar cartões, registrar compras e parcelas e acompanhar faturas e limites."
    />
  );
}
