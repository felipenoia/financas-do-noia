"use client";

import { RecordActions } from "@/components/shared/record-actions";
import { formatCents } from "@/lib/money";
import { deleteAccountAction, setAccountArchivedAction } from "../actions";
import type { AccountRow } from "../queries";
import { AccountForm } from "./account-form";

/** Editar, arquivar, reativar e excluir uma conta (página da conta). */
export function AccountActions({ account }: { account: AccountRow }) {
  const archiveWarning =
    account.balanceCents !== 0
      ? ` O saldo de ${formatCents(account.balanceCents)} deixa de entrar no saldo total do painel.`
      : "";

  return (
    <RecordActions
      archived={account.archived}
      setArchived={(archived) => setAccountArchivedAction(account.id, archived)}
      remove={() => deleteAccountAction(account.id)}
      afterDeleteHref="/contas"
      archiveTitle="Arquivar esta conta?"
      archiveDescription={`"${account.name}" sai das listas de lançamento, mas o histórico continua guardado. Você pode reativar quando quiser.${archiveWarning}`}
      deleteTitle="Excluir esta conta?"
      deleteDescription={`"${account.name}" será excluída. Só é possível excluir contas sem movimentações; com histórico, arquive. Essa ação não pode ser desfeita.`}
      editTitle="Editar conta"
      editDescription="Mudar o saldo inicial ou a data recalcula o saldo da conta."
      savedMessage="Conta atualizada."
      renderForm={(onSaved) => <AccountForm initial={account} onSaved={onSaved} />}
    />
  );
}
