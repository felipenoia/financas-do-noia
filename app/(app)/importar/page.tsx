import type { Metadata } from "next";
import { navItems } from "@/components/layout/nav-items";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";

export const metadata: Metadata = { title: navItems.import.label };

export default function ImportPage() {
  return (
    <ComingSoonPage
      item={navItems.import}
      description="Traga movimentações de arquivos OFX ou CSV."
      upcoming="Aqui você vai importar extratos OFX e CSV, conferir uma prévia e confirmar antes de salvar."
    />
  );
}
