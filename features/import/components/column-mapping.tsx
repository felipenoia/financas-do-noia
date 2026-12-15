"use client";

import { useId, useState } from "react";
import { Segmented } from "@/components/shared/segmented";
import { SelectField } from "@/components/shared/select-field";
import { Button } from "@/components/ui/button";
import type { PreviewResult } from "../actions";
import type { CsvMapping } from "../parsers/csv";
import { ScrollTable } from "@/components/shared/scroll-table";

type ColumnMappingProps = {
  result: Extract<PreviewResult, { status: "mapping" }>;
  pending: boolean;
  onBack: () => void;
  onConfirm: (mapping: CsvMapping) => void;
};

/** Mapeamento de colunas do CSV: o usuário confirma data, descrição e valor. */
export function ColumnMapping({ result, pending, onBack, onConfirm }: ColumnMappingProps) {
  const initial = result.mapping;
  const [date, setDate] = useState(initial.date);
  const [description, setDescription] = useState(initial.description);
  const [mode, setMode] = useState<CsvMapping["amountMode"]>(initial.amountMode);
  const [amount, setAmount] = useState(initial.amountMode === "single" ? initial.amount : 0);
  const [credit, setCredit] = useState(initial.amountMode === "split" ? initial.credit : 0);
  const [debit, setDebit] = useState(initial.amountMode === "split" ? initial.debit : 1);
  const formId = useId();

  const columnOptions = result.columns.map((label, index) => (
    <option key={index} value={index}>
      {label}
    </option>
  ));
  const select = (key: string, label: string, value: number, onChange: (value: number) => void) => (
    <SelectField
      id={`${formId}-${key}`}
      name={key}
      label={label}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {columnOptions}
    </SelectField>
  );

  function confirm() {
    const base = { headerRow: initial.headerRow, date, description };
    onConfirm(
      mode === "single"
        ? { ...base, amountMode: "single", amount }
        : { ...base, amountMode: "split", credit, debit },
    );
  }

  return (
    <section
      aria-label="Colunas do CSV"
      className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 md:p-6"
    >
      <div>
        <h2 className="text-base font-semibold">Confira as colunas</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {result.fileName}: diga qual coluna é a data, a descrição e o valor. Guardamos essa
          escolha para o próximo arquivo desta conta.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {select("date", "Data", date, setDate)}
        {select("description", "Descrição", description, setDescription)}
      </div>
      <Segmented
        label="Como vem o valor"
        value={mode}
        onChange={setMode}
        options={[
          { value: "single", label: "Uma coluna" },
          { value: "split", label: "Crédito e débito" },
        ]}
      />
      {mode === "single" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {select("amount", "Valor (negativo = saída)", amount, setAmount)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {select("credit", "Crédito (entradas)", credit, setCredit)}
          {select("debit", "Débito (saídas)", debit, setDebit)}
        </div>
      )}

      <ScrollTable label="Primeiras linhas do arquivo" className="rounded-xl border">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Primeiras linhas do arquivo</caption>
          <thead className="bg-secondary/60 text-muted-foreground">
            <tr>
              {result.columns.map((label, index) => (
                <th key={index} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.sample.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t">
                {result.columns.map((_, index) => (
                  <td key={index} className="px-3 py-2 whitespace-nowrap">
                    {row[index] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>

      <div className="flex flex-wrap gap-2">
        <Button size="lg" className="h-11 px-6" disabled={pending} onClick={confirm}>
          {pending ? "Lendo…" : "Ver prévia"}
        </Button>
        <Button variant="secondary" size="lg" className="h-11" onClick={onBack} disabled={pending}>
          Voltar
        </Button>
      </div>
    </section>
  );
}
