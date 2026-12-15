"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type CloseSheet = (message?: string) => void;

const CloseSheetContext = createContext<CloseSheet | null>(null);

/** Fecha a folha aberta por SheetButton (sem folha, não faz nada). */
export function useCloseSheet(): CloseSheet {
  const close = useContext(CloseSheetContext);
  return close ?? noop;
}

function noop() {}

/** Dá a uma folha própria o mesmo "fechar ao salvar" do SheetButton. */
export function CloseSheetProvider({
  close,
  children,
}: {
  close: CloseSheet;
  children: ReactNode;
}) {
  return <CloseSheetContext.Provider value={close}>{children}</CloseSheetContext.Provider>;
}

type SheetButtonProps = {
  label: ReactNode;
  title: string;
  description: string;
  variant?: "default" | "secondary" | "outline" | "ghost";
  children: ReactNode;
};

/**
 * Botão que abre uma folha lateral com um formulário. Ao salvar, a folha fecha
 * e a mensagem de sucesso aparece numa linha própria (use dentro de flex-wrap).
 */
export function SheetButton({
  label,
  title,
  description,
  variant = "secondary",
  children,
}: SheetButtonProps) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <Button
        variant={variant}
        size="lg"
        className="h-10"
        onClick={() => {
          setMessage(null);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <CloseSheetContext.Provider
              value={(text) => {
                setOpen(false);
                setMessage(text ?? null);
              }}
            >
              {open ? children : null}
            </CloseSheetContext.Provider>
          </div>
        </SheetContent>
      </Sheet>
      {message ? (
        <p role="status" className="basis-full text-sm text-income">
          {message}
        </p>
      ) : null}
    </>
  );
}
