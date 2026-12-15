"use client";

import { RecordActions } from "@/components/shared/record-actions";
import { deleteCardAction, setCardArchivedAction } from "../actions";
import type { CardRow } from "../queries";
import { CardForm, type PaymentAccountOption } from "./card-form";

/** Editar, arquivar, reativar e excluir um cartão (página do cartão). */
export function CardActions({
  card,
  accounts,
}: {
  card: CardRow;
  accounts: PaymentAccountOption[];
}) {
  return (
    <RecordActions
      archived={card.archived}
      setArchived={(archived) => setCardArchivedAction(card.id, archived)}
      remove={() => deleteCardAction(card.id)}
      afterDeleteHref="/cartoes"
      archiveTitle="Arquivar este cartão?"
      archiveDescription={`"${card.name}" sai das listas de lançamento, mas compras e faturas continuam guardadas. Você pode reativar quando quiser.`}
      deleteTitle="Excluir este cartão?"
      deleteDescription={`"${card.name}" será excluído. Só é possível excluir cartões sem compras nem faturas; com histórico, arquive. Essa ação não pode ser desfeita.`}
      editTitle="Editar cartão"
      editDescription="Novos dias de fechamento e vencimento valem para as próximas faturas."
      savedMessage="Cartão atualizado."
      renderForm={(onSaved) => <CardForm accounts={accounts} initial={card} onSaved={onSaved} />}
    />
  );
}
