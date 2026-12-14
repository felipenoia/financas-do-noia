"use client";

import { Construction } from "lucide-react";
import type { ReactElement } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type QuickAddSheetProps = {
  /** Botão que abre a folha (o "+" no celular ou "Novo lançamento" no computador). */
  trigger: ReactElement;
  side: "bottom" | "right";
};

// Folha de lançamento rápido (seção 8 do planejamento). O formulário de despesa,
// receita e transferência é implementado na Fase 6; até lá a folha informa isso,
// sem simular gravação.
export function QuickAddSheet({ trigger, side }: QuickAddSheetProps) {
  return (
    <Sheet>
      <SheetTrigger render={trigger} />
      <SheetContent side={side}>
        <SheetHeader>
          <SheetTitle>Novo lançamento</SheetTitle>
          <SheetDescription>Registre uma despesa, receita ou transferência.</SheetDescription>
        </SheetHeader>
        <div className="mx-4 mb-6 flex items-start gap-3 rounded-xl border border-dashed p-4">
          <Construction
            className="mt-0.5 size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm text-muted-foreground">
            O lançamento rápido será ativado na etapa de receitas e despesas. Por enquanto, nenhum
            valor pode ser registrado.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
