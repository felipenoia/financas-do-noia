"use client";

import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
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

type ActionResult = { ok: boolean; message: string };
type Feedback = { tone: "success" | "error"; text: string } | null;

type RecordActionsProps = {
  archived: boolean;
  setArchived: (archived: boolean) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
  /** Para onde ir depois de excluir. */
  afterDeleteHref: string;
  archiveTitle: string;
  archiveDescription: string;
  deleteTitle: string;
  deleteDescription: string;
  editTitle: string;
  editDescription: string;
  savedMessage: string;
  /** O formulário de edição; chame onSaved depois de salvar. */
  renderForm: (onSaved: () => void) => ReactNode;
  /** Botões extras antes de Editar (ex.: concluir a meta). */
  leading?: ReactNode;
};

/**
 * Editar, arquivar, reativar e excluir um registro com histórico (conta,
 * cartão, meta). Arquivar e excluir pedem confirmação antes.
 */
export function RecordActions(props: RecordActionsProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();

  async function archive() {
    const result = await props.setArchived(true);
    setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
  }

  function unarchive() {
    startTransition(async () => {
      const result = await props.setArchived(false);
      setFeedback({ tone: result.ok ? "success" : "error", text: result.message });
    });
  }

  async function remove() {
    const result = await props.remove();
    if (result.ok) {
      router.push(props.afterDeleteHref);
      return;
    }
    setFeedback({ tone: "error", text: result.message });
  }

  return (
    <div className="flex flex-col gap-3">
      <div aria-live="polite" className="empty:hidden">
        {feedback ? <FormMessage tone={feedback.tone}>{feedback.text}</FormMessage> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {props.leading}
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
        {props.archived ? (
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
            title={props.archiveTitle}
            description={props.archiveDescription}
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
          title={props.deleteTitle}
          description={props.deleteDescription}
          confirmLabel="Excluir"
          pendingLabel="Excluindo…"
          onConfirm={remove}
        />
      </div>

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{props.editTitle}</SheetTitle>
            <SheetDescription>{props.editDescription}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {props.renderForm(() => {
              setEditing(false);
              setFeedback({ tone: "success", text: props.savedMessage });
            })}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
