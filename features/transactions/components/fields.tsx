"use client";

import type { Ref } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// Campos comuns aos formulários de lançamento (receita, despesa e transferência).

type AmountFieldProps = {
  id: string;
  defaultValue: string;
  errors?: string[];
  autoFocus?: boolean;
  /** Cor do valor: despesa, receita ou neutra (transferência). */
  tone: "expense" | "income" | "neutral";
  ref?: Ref<HTMLInputElement>;
};

/** Valor em destaque (seção 8): o campo principal do lançamento. */
export function AmountField({ id, defaultValue, errors, autoFocus, tone, ref }: AmountFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Valor</Label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lg text-muted-foreground">
          R$
        </span>
        <input
          ref={ref}
          id={id}
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          autoFocus={autoFocus}
          defaultValue={defaultValue}
          aria-invalid={Boolean(errors) || undefined}
          aria-describedby={errors ? `${id}-erro` : undefined}
          className={cn(
            "h-14 w-full rounded-xl border border-input bg-input/30 pr-3 pl-12 text-2xl font-semibold tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive/50",
            tone === "expense"
              ? "text-expense"
              : tone === "income"
                ? "text-income"
                : "text-foreground",
          )}
        />
      </div>
      {errors ? (
        <p id={`${id}-erro`} className="text-xs text-expense">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

type NotesFieldProps = { id: string; defaultValue: string; errors?: string[] };

export function NotesField({ id, defaultValue, errors }: NotesFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Observações</Label>
      <textarea
        id={id}
        name="notes"
        rows={3}
        maxLength={500}
        defaultValue={defaultValue}
        aria-invalid={Boolean(errors) || undefined}
        className="min-h-20 w-full rounded-lg border border-input bg-input/30 px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
      />
      {errors ? <p className="text-xs text-expense">{errors[0]}</p> : null}
    </div>
  );
}
