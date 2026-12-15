import type { z } from "@/lib/zod";

export type FieldErrors = Partial<Record<string, string[]>>;

export type FormState =
  | { status: "idle" }
  | {
      status: "error";
      message?: string;
      fieldErrors?: FieldErrors;
      values?: Record<string, string>;
    }
  | { status: "success"; message: string };

export const initialFormState: FormState = { status: "idle" };

export function validationError(error: z.ZodError, values?: Record<string, string>): FormState {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { status: "error", fieldErrors, values };
}

/** Lê um campo de texto do FormData; arquivos e ausência viram string vazia. */
export function textField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
