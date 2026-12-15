import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type SelectFieldProps = ComponentProps<"select"> & {
  name: string;
  label: string;
  errors?: string[];
  hint?: string;
};

/**
 * Lista de escolha nativa, com o mesmo visual dos campos de texto. O <select>
 * nativo abre o seletor do próprio sistema no celular, que é o mais rápido de
 * usar com o polegar.
 */
export function SelectField({
  name,
  label,
  errors,
  hint,
  id,
  className,
  children,
  ...selectProps
}: SelectFieldProps) {
  const selectId = id ?? name;
  const errorId = `${selectId}-erro`;
  const hintId = `${selectId}-dica`;
  const invalid = Boolean(errors?.length);
  const describedBy = [invalid ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={selectId}>{label}</Label>
      <div className="relative">
        <select
          id={selectId}
          name={name}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy || undefined}
          className={cn(
            "h-11 w-full min-w-0 appearance-none rounded-lg border border-input bg-input/30 pr-9 pl-3 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive/50 md:text-sm",
            className,
          )}
          {...selectProps}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
      {hint && !invalid ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p id={errorId} className="text-xs text-expense">
          {errors?.[0]}
        </p>
      ) : null}
    </div>
  );
}
