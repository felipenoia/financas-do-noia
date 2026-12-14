import { Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

type BrandProps = {
  /** Esconde o nome e mostra só o símbolo (barra lateral compacta). */
  compact?: boolean;
  className?: string;
};

export function Brand({ compact = false, className }: BrandProps) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
        <Wallet className="size-5" aria-hidden="true" />
      </span>
      <span className={cn("leading-tight", compact && "sr-only")}>
        <span className="block text-sm font-semibold text-foreground">Finanças do Noia</span>
        <span className="block text-xs text-muted-foreground">Seu dinheiro sob controle.</span>
      </span>
    </span>
  );
}
