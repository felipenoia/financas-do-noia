"use client";

import { Ellipsis, Plus } from "lucide-react";
import { Suspense, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { usePathname } from "next/navigation";
import { NavLink } from "./nav-link";
import { isActivePath, mobileMoreItems, mobilePrimaryItems } from "./nav-items";
import { QuickAddSheet } from "./quick-add-sheet";
import { SignOutButton } from "./sign-out-button";

// Barra inferior do celular (decisão P8): Painel, Movimentações, botão "+",
// Cartões e menu "Mais".
export function MobileNav() {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/80 md:hidden"
    >
      <div className="mx-auto flex h-16 max-w-md items-stretch px-2">
        {mobilePrimaryItems.left.map((item) => (
          <NavLink key={item.href} item={item} variant="bottom" />
        ))}

        <div className="flex flex-1 items-center justify-center">
          <QuickAddSheet
            side="bottom"
            trigger={
              <button
                type="button"
                aria-label="Novo lançamento"
                className="grid size-12 -translate-y-3 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-black/40 ring-4 ring-background transition-transform outline-none focus-visible:ring-ring active:scale-95"
              >
                <Plus className="size-6" aria-hidden="true" />
              </button>
            }
          />
        </div>

        {mobilePrimaryItems.right.map((item) => (
          <NavLink key={item.href} item={item} variant="bottom" />
        ))}

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger
            render={
              <button
                type="button"
                className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring has-data-more-active:text-income"
              >
                {/* O destaque depende do endereço, conhecido só na requisição. */}
                <Suspense fallback={null}>
                  <MoreActiveFlag />
                </Suspense>
                <Ellipsis className="size-5" aria-hidden="true" />
                <span>Mais</span>
              </button>
            }
          />
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>Mais opções</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-1 px-2 pb-4">
              {mobileMoreItems.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  variant="menu"
                  onNavigate={() => setMoreOpen(false)}
                />
              ))}
              <div className="mt-2 border-t pt-2">
                <SignOutButton variant="menu" />
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}

/** Marca o botão "Mais" quando a página atual está dentro dele. */
function MoreActiveFlag() {
  const pathname = usePathname();
  const active = mobileMoreItems.some((item) => isActivePath(pathname, item.href));
  return active ? <span data-more-active hidden /> : null;
}
