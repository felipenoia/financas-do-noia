import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Ação opcional (ex.: botão "Cadastre sua primeira conta"). */
  action?: ReactNode;
  className?: string;
};

/** Estado vazio explicativo (seção 8 do planejamento). */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <section
      className={cn(
        "flex flex-col items-center rounded-2xl border border-dashed bg-card/40 px-6 py-12 text-center md:py-16",
        className,
      )}
    >
      <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-secondary text-income">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </section>
  );
}
