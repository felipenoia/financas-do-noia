"use client";

import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormMessage } from "@/components/shared/form-message";
import { CloseSheetProvider } from "@/components/shared/sheet-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type DangerAction = {
  label: string;
  confirmTitle: string;
  confirmDescription: string;
  pendingLabel: string;
  run: () => Promise<{ ok: boolean; message: string }>;
};

type LineSheetProps = {
  /** Conteúdo da linha da lista (vira o botão que abre a folha). */
  row: ReactNode;
  /** Nome acessível do botão da linha. */
  label: string;
  title: string;
  description: string;
  /** Formulário de edição, se a linha puder ser editada. */
  children?: ReactNode;
  actions: DangerAction[];
};

/** Uma linha de lista (fatura, meta) que abre uma folha para editar, cancelar ou excluir. */
export function LineSheet({ row, label, title, description, children, actions }: LineSheetProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function close(message?: string) {
    setOpen(false);
    setNotice(message ?? null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setNotice(null);
          setOpen(true);
        }}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-secondary/60 focus-visible:bg-secondary/60"
      >
        {/* O nome lido pelo leitor de tela começa pelo rótulo e inclui o texto
            visível da linha (WCAG 2.5.3, rótulo no nome). */}
        <span className="sr-only">{label}: </span>
        {row}
      </button>
      {notice ? (
        <p role="status" className="px-4 pb-3 text-sm text-income">
          {notice}
        </p>
      ) : null}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-6 px-4 pb-6">
            {error ? <FormMessage tone="error">{error}</FormMessage> : null}
            {children ? <CloseSheetProvider close={close}>{children}</CloseSheetProvider> : null}
            {actions.length > 0 ? (
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {actions.map((action) => (
                  <ConfirmDialog
                    key={action.label}
                    trigger={
                      <Button variant="destructive" size="lg" className="h-10">
                        {action.label}
                      </Button>
                    }
                    title={action.confirmTitle}
                    description={action.confirmDescription}
                    confirmLabel={action.label}
                    pendingLabel={action.pendingLabel}
                    onConfirm={async () => {
                      const result = await action.run();
                      if (result.ok) close(result.message);
                      else setError(result.message);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
