import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Tabela que pode rolar na horizontal em telas estreitas. A área de rolagem
 * recebe foco e nome, para quem usa teclado conseguir rolar (WCAG 2.1.1).
 */
export function ScrollTable({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        "overflow-x-auto rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {children}
    </div>
  );
}
