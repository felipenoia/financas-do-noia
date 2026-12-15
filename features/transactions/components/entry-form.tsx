"use client";

import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/shared/segmented";
import type { FlowListItem, TransactionFormOptions, TransferListItem } from "../queries";
import type { FlowType } from "../schemas";
import { TransactionForm } from "./transaction-form";
import { TransferForm } from "./transfer-form";

type EntryKind = FlowType | "transfer";

type EntryFormProps = {
  options: TransactionFormOptions;
  /** Movimentação a editar; sem ela, cria uma nova. */
  initial?: FlowListItem | TransferListItem;
  onSaved?: () => void;
};

const KIND_OPTIONS = [
  { value: "expense", label: "Despesa", activeClass: "bg-expense/20 text-expense" },
  { value: "income", label: "Receita", activeClass: "bg-income/15 text-income" },
  { value: "transfer", label: "Transferência" },
] as const satisfies readonly { value: EntryKind; label: string; activeClass?: string }[];

/**
 * Lançamento com abas Despesa, Receita e Transferência (seção 8 do
 * planejamento). Na edição, receita e despesa podem trocar entre si; uma
 * transferência continua transferência.
 */
export function EntryForm({ options, initial, onSaved }: EntryFormProps) {
  const [kind, setKind] = useState<EntryKind>(initial?.type ?? "expense");

  if (initial?.type === "transfer") {
    return <TransferForm options={options} initial={initial} onSaved={onSaved} />;
  }

  if (options.accounts.length === 0 && !initial) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-dashed p-4 text-sm">
        <p className="text-muted-foreground">
          Para registrar receitas e despesas, cadastre primeiro uma conta (banco, poupança ou
          carteira).
        </p>
        <Link href="/contas" className="font-medium text-income underline-offset-4 hover:underline">
          Cadastrar conta
        </Link>
      </div>
    );
  }

  const kinds = initial
    ? KIND_OPTIONS.filter((option) => option.value !== "transfer")
    : KIND_OPTIONS;

  return (
    <div className="flex flex-col gap-4">
      <Segmented label="Tipo" value={kind} onChange={setKind} options={[...kinds]} />
      {kind === "transfer" ? (
        <TransferForm options={options} onSaved={onSaved} />
      ) : (
        <TransactionForm type={kind} options={options} initial={initial} onSaved={onSaved} />
      )}
    </div>
  );
}
