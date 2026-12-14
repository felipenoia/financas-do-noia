import {
  ArrowLeftRight,
  ChartColumn,
  CreditCard,
  FileUp,
  Landmark,
  LayoutDashboard,
  Settings,
  Target,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

// Fonte única dos destinos de navegação (seção 8 do planejamento e decisão P8).
// Rotas em português e código em inglês (decisão T2).
export const navItems = {
  dashboard: { href: "/painel", label: "Painel", icon: LayoutDashboard },
  transactions: { href: "/movimentacoes", label: "Movimentações", icon: ArrowLeftRight },
  accounts: { href: "/contas", label: "Contas", icon: Landmark },
  cards: { href: "/cartoes", label: "Cartões", icon: CreditCard },
  reports: { href: "/relatorios", label: "Relatórios", icon: ChartColumn },
  goals: { href: "/metas", label: "Metas", icon: Target },
  import: { href: "/importar", label: "Importar extrato", icon: FileUp },
  settings: { href: "/configuracoes", label: "Configurações", icon: Settings },
} as const satisfies Record<string, NavItem>;

/** Barra lateral (computador): destinos principais, na ordem do planejamento. */
export const sidebarItems: readonly NavItem[] = [
  navItems.dashboard,
  navItems.transactions,
  navItems.accounts,
  navItems.cards,
  navItems.reports,
  navItems.goals,
  navItems.import,
];

/** Rodapé da barra lateral. */
export const sidebarFooterItems: readonly NavItem[] = [navItems.settings];

/** Barra inferior (celular), decisão P8: dois destinos de cada lado do botão "+". */
export const mobilePrimaryItems = {
  left: [navItems.dashboard, navItems.transactions],
  right: [navItems.cards],
} as const;

/** Menu "Mais" (celular), decisão P8. */
export const mobileMoreItems: readonly NavItem[] = [
  navItems.accounts,
  navItems.reports,
  navItems.goals,
  navItems.import,
  navItems.settings,
];

/** Indica se a rota atual pertence ao destino (inclui sub-rotas). */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
