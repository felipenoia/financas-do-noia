"use client";

import Link from "next/link";
import { Brand } from "./brand";
import { NavLink } from "./nav-link";
import { sidebarFooterItems, sidebarItems } from "./nav-items";
import { SignOutButton } from "./sign-out-button";

// Barra lateral fixa: compacta (só ícones) em tablets e completa a partir de 1024 px.
// Escondida no celular, onde a navegação é a barra inferior.
export function AppSidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[4.5rem] flex-col border-r border-sidebar-border bg-sidebar px-3 py-5 md:flex lg:w-64">
      <Link
        href="/painel"
        className="mb-8 flex justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring lg:justify-start lg:px-1"
      >
        <Brand compact className="lg:hidden" />
        <Brand className="hidden lg:flex" />
      </Link>
      <nav aria-label="Navegação principal" className="flex flex-1 flex-col gap-1">
        {sidebarItems.map((item) => (
          <NavLink key={item.href} item={item} variant="sidebar" />
        ))}
      </nav>
      <nav aria-label="Configurações" className="flex flex-col gap-1 border-t pt-4">
        {sidebarFooterItems.map((item) => (
          <NavLink key={item.href} item={item} variant="sidebar" />
        ))}
        <SignOutButton variant="sidebar" />
      </nav>
    </aside>
  );
}
