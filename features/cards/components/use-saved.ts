"use client";

import { useEffect, useRef } from "react";
import { useCloseSheet } from "@/components/shared/sheet-button";
import type { FormState } from "@/lib/forms/form-state";

/** Fecha a folha e avisa quem chamou quando o formulário salva com sucesso. */
export function useSaved(state: FormState, onSaved?: () => void) {
  const close = useCloseSheet();
  const callback = useRef(onSaved);
  useEffect(() => {
    callback.current = onSaved;
  });
  useEffect(() => {
    if (state.status === "success") {
      callback.current?.();
      close(state.message);
    }
  }, [state, close]);
}
