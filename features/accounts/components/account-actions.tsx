"use client";

import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormMessage } from "@/components/shared/form-message";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatCents } from "@/lib/money";
import { deleteAccountAction, setAccountArchivedAction } from "../actions";
import type { AccountRow } from "../queries";
import { AccountForm } from "./account-form";

type Feedback = { tone: "success" | "error"; text: string } | null;

/** Editar, arquivar, reativar e excluir uma conta (página da conta). */
export function AccountActions({ account }: { account: AccountRow }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();

  async function archive() {
    const result = await setAccountArchivedAction(account.id, true);
    setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
  }

  function unarchive() {
    startTransition(async () => {
      const result = await setAccountArchivedAction(account.id, false);
      setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
    });
  }

  async function remove() {
    const result = await deleteAccountAction(account.id);
    if (result.ok) {
      router.push("/contas");
      return;
    }
    setFeedback({ tone: "error", text: result.message });
  }

  const archiveWarning =
    account.balanceCents !== 0
      ? ` O saldo de ${formatCents(account.balanceCents)} deixa de entrar no saldo total do painel.`
      : "";

  return (
    <div className="flex flex-col gap-3">
      <div aria-live="polite" className="empty:hidden">
        {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="lg"
          className="h-10"
          onClick={() => {
            setFeedback(null);
            setEditing(true);
          }}
        >
          <Pencil aria-hidden="true" />
          Editar
        </Button>
        {account.archived ? (
          <Button
            variant="secondary"
            size="lg"
            className="h-10"
            disabled={isPending}
            onClick={unarchive}
          >
            <ArchiveRestore aria-hidden="true" />
            {isPending ? "Reativando…" : "Reativar"}
          </Button>
        ) : (
          <ConfirmDialog
            trigger={
              <Button variant="secondary" size="lg" className="h-10">
                <Archive aria-hidden="true" />
                Arquivar
              </Button>
            }
            title="Arquivar esta conta?"
            description={`"${account.name}" sai das listas de lançamento, mas o histórico continua guardado. Você pode reativar quando quiser.${archiveWarning}`}
            confirmLabel="Arquivar"
            pendingLabel="Arquivando…"
            onConfirm={archive}
          />
        )}
        <ConfirmDialog
          trigger={
            <Button variant="destructive" size="lg" className="h-10">
              <Trash2 aria-hidden="true" />
              Excluir
            </Button>
          }
          title="Excluir esta conta?"
          description={`"${account.name}" será excluída. Só é possível excluir contas sem movimentações; com histórico, arquive. Essa ação não pode ser desfeita.`}
          confirmLabel="Excluir"
          pendingLabel="Excluindo…"
          onConfirm={remove}
        />
      </div>

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Editar conta</SheetTitle>
            <SheetDescription>
              Mudar o saldo inicial ou a data recalcula o saldo da conta.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <AccountForm
              initial={account}
              onSaved={() => {
                setEditing(false);
                setFeedback({ tone: "success", text: "Conta atualizada." });
              }}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
