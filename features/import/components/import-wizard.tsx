"use client";

import { FileUp } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { FormMessage } from "@/components/shared/form-message";
import { SelectField } from "@/components/shared/select-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { AccountOption, CategoryOption } from "@/features/transactions/queries";
import {
  confirmCardImportAction,
  confirmImportAction,
  previewImportAction,
  type PreviewResult,
} from "../actions";
import type { CardImportPreview } from "../card-preview";
import type { CsvMapping } from "../parsers/csv";
import type { ImportPreview } from "../preview";
import { MAX_FILE_BYTES } from "../schemas";
import { CardPreviewTable } from "./card-preview-table";
import { ColumnMapping } from "./column-mapping";
import { PreviewTable } from "./preview-table";

type Step =
  | { name: "file" }
  | { name: "mapping"; result: Extract<PreviewResult, { status: "mapping" }> }
  | { name: "preview"; preview: ImportPreview }
  | { name: "card-preview"; preview: CardImportPreview }
  | { name: "done"; message: string; card: boolean };

export type CardOption = { id: string; name: string };

type ImportWizardProps = {
  accounts: AccountOption[];
  cards: CardOption[];
  categories: CategoryOption[];
  /** Destino já escolhido pela URL ("account:<id>" ou "card:<id>"). */
  initialTarget?: string;
};

/**
 * Assistente de importação (seção 8 do planejamento): arquivo, colunas (só
 * CSV), prévia e confirmação. Nada é gravado antes do botão Importar.
 */
export function ImportWizard({ accounts, cards, categories, initialTarget }: ImportWizardProps) {
  const [step, setStep] = useState<Step>({ name: "file" });
  const targets = [
    ...accounts.map((account) => `account:${account.id}`),
    ...cards.map((card) => `card:${card.id}`),
  ];
  const [accountId, setAccountId] = useState(
    initialTarget && targets.includes(initialTarget) ? initialTarget : (targets[0] ?? ""),
  );
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formId = useId();

  function read(
    mapping: CsvMapping | null,
    chosen: File | null = file,
    account: string = accountId,
  ) {
    if (!chosen) {
      setError("Escolha um arquivo OFX ou CSV.");
      return;
    }
    if (chosen.size > MAX_FILE_BYTES) {
      setError("O arquivo passa de 4 MB. Exporte um período menor.");
      return;
    }
    const data = new FormData();
    data.set("target", account);
    data.set("file", chosen);
    if (mapping) data.set("mapping", JSON.stringify(mapping));
    setError(null);
    startTransition(async () => {
      try {
        const result = await previewImportAction(data);
        if (result.status === "error") setError(result.message);
        else if (result.status === "mapping") setStep({ name: "mapping", result });
        else if (result.status === "card-preview")
          setStep({ name: "card-preview", preview: result.preview });
        else setStep({ name: "preview", preview: result.preview });
      } catch {
        setError("Não foi possível enviar o arquivo. Tente de novo.");
      }
    });
  }

  function restart() {
    setStep({ name: "file" });
    setFile(null);
    setError(null);
  }

  if (targets.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-dashed p-5 text-sm">
        <p className="text-muted-foreground">
          Para importar um extrato, cadastre primeiro a conta bancária ou o cartão de onde ele veio.
        </p>
        <Link href="/contas" className="font-medium text-income underline-offset-4 hover:underline">
          Cadastrar conta
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <StepIndicator current={step.name === "card-preview" ? "preview" : step.name} />
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}

      {step.name === "file" ? (
        <form
          className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            // Lê o arquivo do próprio formulário: vale mesmo se ele foi escolhido
            // antes de a página terminar de carregar.
            const chosen = new FormData(event.currentTarget).get("file");
            const selected = chosen instanceof File && chosen.size > 0 ? chosen : null;
            const account = new FormData(event.currentTarget).get("target");
            if (typeof account === "string") setAccountId(account);
            setFile(selected);
            read(null, selected, typeof account === "string" ? account : accountId);
          }}
          noValidate
        >
          <SelectField
            id={`${formId}-conta`}
            name="target"
            label="Extrato de"
            defaultValue={accountId}
          >
            {accounts.length > 0 ? (
              <optgroup label="Contas">
                {accounts.map((account) => (
                  <option key={account.id} value={`account:${account.id}`}>
                    {account.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {cards.length > 0 ? (
              <optgroup label="Cartões (fatura)">
                {cards.map((card) => (
                  <option key={card.id} value={`card:${card.id}`}>
                    {card.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </SelectField>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${formId}-arquivo`}>Arquivo OFX ou CSV</Label>
            <input
              id={`${formId}-arquivo`}
              name="file"
              type="file"
              accept=".ofx,.csv,.txt,application/x-ofx,text/csv"
              className="block w-full rounded-lg border border-input bg-input/30 text-sm text-muted-foreground file:mr-3 file:h-11 file:border-0 file:bg-secondary file:px-4 file:text-sm file:font-medium file:text-foreground"
            />
            <p className="text-xs text-muted-foreground">
              Até 4 MB e 5.000 movimentações. O arquivo não é guardado: só o nome e um resumo.
            </p>
          </div>
          <Button type="submit" size="lg" className="h-11 sm:self-start sm:px-6" disabled={pending}>
            <FileUp aria-hidden="true" />
            {pending ? "Lendo o arquivo…" : "Ler arquivo"}
          </Button>
        </form>
      ) : null}

      {step.name === "mapping" ? (
        <ColumnMapping
          result={step.result}
          pending={pending}
          onBack={restart}
          onConfirm={(mapping) => read(mapping)}
        />
      ) : null}

      {step.name === "preview" ? (
        <PreviewTable
          preview={step.preview}
          categories={categories}
          onCancel={restart}
          onConfirm={async (payload) => {
            const result = await confirmImportAction(payload);
            if (result.ok) setStep({ name: "done", message: result.message, card: false });
            return result;
          }}
        />
      ) : null}

      {step.name === "card-preview" ? (
        <CardPreviewTable
          preview={step.preview}
          categories={categories}
          onCancel={restart}
          onConfirm={async (payload) => {
            const result = await confirmCardImportAction(payload);
            if (result.ok) setStep({ name: "done", message: result.message, card: true });
            return result;
          }}
        />
      ) : null}

      {step.name === "done" ? (
        <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6">
          <FormMessage tone="success">{step.message}</FormMessage>
          <p className="text-sm text-muted-foreground">
            {step.card
              ? "Os lançamentos já aparecem nas faturas do cartão e no limite. Se algo saiu errado, desfaça pelo histórico abaixo."
              : "As movimentações já aparecem nos saldos e em Movimentações. Se algo saiu errado, desfaça pelo histórico abaixo."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={step.card ? `/cartoes/${accountId.slice("card:".length)}` : "/movimentacoes"}
              className={buttonVariants({ size: "lg", className: "h-10 px-4" })}
            >
              {step.card ? "Ver fatura do cartão" : "Ver movimentações"}
            </Link>
            <Button variant="secondary" size="lg" className="h-10" onClick={restart}>
              Importar outro arquivo
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const STEPS = [
  { name: "file", label: "Arquivo" },
  { name: "mapping", label: "Colunas" },
  { name: "preview", label: "Prévia" },
  { name: "done", label: "Pronto" },
] as const;

function StepIndicator({ current }: { current: Exclude<Step["name"], "card-preview"> }) {
  const currentIndex = STEPS.findIndex((step) => step.name === current);
  return (
    <ol aria-label="Etapas da importação" className="flex gap-2 text-xs">
      {STEPS.map((step, index) => (
        <li
          key={step.name}
          aria-current={index === currentIndex ? "step" : undefined}
          className={
            index === currentIndex
              ? "rounded-full bg-income/15 px-3 py-1 font-medium text-income"
              : index < currentIndex
                ? "rounded-full px-3 py-1 text-foreground"
                : "rounded-full px-3 py-1 text-muted-foreground"
          }
        >
          {index + 1}. {step.label}
        </li>
      ))}
    </ol>
  );
}
