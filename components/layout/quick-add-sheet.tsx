"use client";

import { usePathname } from "next/navigation";
import { useState, useTransition, type ReactElement } from "react";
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
import { TransactionForm } from "@/features/transactions/components/transaction-form";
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
// Transferências entram com as contas bancárias, na Fase 7.
export function QuickAddSheet({ trigger, side }: QuickAddSheetProps) {
  const [open, setOpen] = useState(false);
  const [optionsState, setOptionsState] = useState<OptionsState>({ status: "idle" });
  const [, startTransition] = useTransition();
  const pathname = usePathname();

  // Fecha a folha ao navegar (ex.: link "Cadastrar conta" dentro dela).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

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
      <SheetTrigger render={trigger} />
      <SheetContent side={side} className="max-h-[92dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Novo lançamento</SheetTitle>
          <SheetDescription>Registre uma despesa ou receita.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {optionsState.status === "ready" ? (
            <TransactionForm options={optionsState.options} />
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
