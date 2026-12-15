"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

type SegmentedOption<T extends string> = { value: T; label: string; activeClass?: string };

/** Escolha entre poucas opções, como botões de rádio (acessível por teclado). */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm leading-none font-medium select-none">{label}</legend>
      <div className="grid h-11 grid-flow-col gap-1 rounded-xl border bg-input/30 p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
              value === option.value && (option.activeClass ?? "bg-secondary text-foreground"),
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
