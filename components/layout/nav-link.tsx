"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { isActivePath, type NavItem } from "./nav-items";

type NavLinkProps = {
  item: NavItem;
  variant: "sidebar" | "bottom" | "menu";
  onNavigate?: () => void;
};

const variantClasses = {
  sidebar:
    "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:max-lg:justify-center md:max-lg:px-0 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
  bottom:
    "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium text-muted-foreground transition-colors data-[active=true]:text-income",
  menu: "flex h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent data-[active=true]:bg-accent",
} as const;

/**
 * Link de navegação com destaque da página atual. Em rotas com parâmetro
 * dinâmico (ex.: /contas/[id]) o endereço só é conhecido na requisição; a
 * versão sem destaque entra no HTML pré-renderizado e o destaque chega em
 * seguida (Cache Components, Next.js 16).
 */
export function NavLink(props: NavLinkProps) {
  return (
    <Suspense fallback={<NavLinkView {...props} active={false} />}>
      <ActiveNavLink {...props} />
    </Suspense>
  );
}

function ActiveNavLink(props: NavLinkProps) {
  const pathname = usePathname();
  return <NavLinkView {...props} active={isActivePath(pathname, props.item.href)} />;
}

function NavLinkView({ item, variant, onNavigate, active }: NavLinkProps & { active: boolean }) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      data-active={active}
      title={variant === "sidebar" ? item.label : undefined}
      onClick={onNavigate}
      className={cn(
        "outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variantClasses[variant],
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className={cn("truncate", variant === "sidebar" && "md:max-lg:sr-only")}>
        {item.label}
      </span>
    </Link>
  );
}
