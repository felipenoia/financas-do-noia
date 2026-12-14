import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.transactions.label };

export default function TransactionsPage() {
  return (
    <ComingSoonPage
      item={navItems.transactions}
      description="Receitas, despesas e transferências."
      upcoming="Aqui você vai registrar, filtrar, editar e excluir suas receitas, despesas e transferências."
    />
  );
}
