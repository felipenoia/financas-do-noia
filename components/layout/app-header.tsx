import { Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Brand } from "./brand";
import { QuickAddSheet } from "./quick-add-sheet";

// Topo da área logada. No celular mostra a marca; no computador, o botão
// "Novo lançamento" (seção 8 do planejamento).
export function AppHeader() {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 md:h-16 md:px-8">
        <Link
          href="/painel"
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
        >
          <Brand />
        </Link>
        <div className="hidden md:block" />
        <QuickAddSheet
          side="right"
          trigger={
            <Button size="lg" className="hidden px-3 md:inline-flex">
              <Plus aria-hidden="true" />
              Novo lançamento
            </Button>
          }
        />
      </div>
    </header>
  );
}
