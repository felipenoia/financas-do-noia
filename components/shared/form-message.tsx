import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type FormMessageProps = { tone: "error" | "success"; children: React.ReactNode };

/** Mensagem de sucesso ou erro do formulário, anunciada a leitores de tela. */
export function FormMessage({ tone, children }: FormMessageProps) {
  const Icon = tone === "error" ? CircleAlert : CircleCheck;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm",
        tone === "error" ? "border-expense/40 text-expense" : "border-income/40 text-income",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
