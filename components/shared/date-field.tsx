"use client";

import type { ComponentProps } from "react";
import { maskBrDate } from "@/lib/dates";
import { FormField } from "./form-field";

type DateFieldProps = Omit<ComponentProps<typeof FormField>, "type" | "defaultValue"> & {
  /** Valor inicial já em DD/MM/AAAA. */
  defaultValue?: string;
};

/**
 * Campo de data sempre em DD/MM/AAAA, independente do idioma do aparelho
 * (decisão D-44). As barras entram sozinhas enquanto a pessoa digita; o
 * teclado numérico abre no celular. O servidor valida e converte.
 */
export function DateField(props: DateFieldProps) {
  return (
    <FormField
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="DD/MM/AAAA"
      maxLength={10}
      onInput={(event) => {
        const input = event.currentTarget;
        input.value = maskBrDate(input.value);
      }}
    />
  );
}
