import type { NavItem } from "@/components/layout/nav-items";
import { EmptyState } from "./empty-state";
import { PageHeader } from "./page-header";

type ComingSoonPageProps = {
  item: NavItem;
  description: string;
  /** O que esta área vai oferecer, dito ao usuário sem prometer dados. */
  upcoming: string;
};

// Página provisória das rotas da área logada na Fase 3. Cada uma é substituída
// pela tela real na fase correspondente; nenhuma exibe dados fictícios.
export function ComingSoonPage({ item, description, upcoming }: ComingSoonPageProps) {
  return (
    <>
      <PageHeader title={item.label} description={description} />
      <EmptyState icon={item.icon} title="Em construção" description={upcoming} />
    </>
  );
}
