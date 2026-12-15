"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition, type ReactElement } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EntryForm } from "@/features/transactions/components/entry-form";
import { loadTransactionFormOptionsAction } from "@/features/transactions/options-action";
import type { TransactionFormOptions } from "@/features/transactions/queries";

type QuickAddSheetProps = {
  /** Botão que abre a folha (o "+" no celular ou "Novo lançamento" no computador). */
  trigger: ReactElement;
  side: "bottom" | "right";
};

type OptionsState =
  | { status: "idle" | "loading" }
  | { status: "ready"; options: TransactionFormOptions }
  | { status: "error"; message: string };

// Folha de lançamento rápido (seção 8 do planejamento). Contas e categorias são
// carregadas a cada abertura, para refletir o que acabou de ser cadastrado.
export function QuickAddSheet({ trigger, side }: QuickAddSheetProps) {
  const [open, setOpen] = useState(false);
  const [optionsState, setOptionsState] = useState<OptionsState>({ status: "idle" });
  const [, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    setOptionsState({ status: "loading" });
    startTransition(async () => {
      const result = await loadTransactionFormOptionsAction();
      setOptionsState(
        result.ok
          ? { status: "ready", options: result.options }
          : { status: "error", message: result.message },
      );
    });
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      {/* Fecha a folha ao navegar (ex.: link "Cadastrar conta" dentro dela). */}
      <Suspense fallback={null}>
        <CloseOnNavigate onNavigate={() => setOpen(false)} />
      </Suspense>
      <SheetTrigger render={trigger} />
      <SheetContent side={side} className="max-h-[92dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Novo lançamento</SheetTitle>
          <SheetDescription>Registre uma despesa, receita ou transferência.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {optionsState.status === "ready" ? (
            <EntryForm options={optionsState.options} />
          ) : optionsState.status === "error" ? (
            <FormMessage tone="error">{optionsState.message}</FormMessage>
          ) : (
            <div aria-busy="true" aria-label="Carregando" className="flex flex-col gap-4">
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-14 rounded-xl" />
              <Skeleton className="h-11 rounded-lg" />
              <Skeleton className="h-11 rounded-lg" />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Avisa quando o endereço muda. Fica num componente à parte, dentro de
 * Suspense, porque em rotas com parâmetro dinâmico o endereço só é conhecido
 * na requisição (Cache Components, Next.js 16).
 */
function CloseOnNavigate({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  const lastPathname = useRef(pathname);
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  });
  useEffect(() => {
    if (pathname === lastPathname.current) return;
    lastPathname.current = pathname;
    onNavigateRef.current();
  }, [pathname]);
  return null;
}
