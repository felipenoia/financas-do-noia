import { LogOut } from "lucide-react";
import { signOutAction } from "@/features/auth/actions";
import { cn } from "@/lib/utils";

type SignOutButtonProps = { variant: "sidebar" | "menu" };

const variantClasses = {
  sidebar:
    "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-expense md:max-lg:justify-center md:max-lg:px-0",
  menu: "flex h-12 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-expense transition-colors hover:bg-accent",
} as const;

/** Sai da conta: revoga a sessão no Supabase e apaga os cookies (seção 5). */
export function SignOutButton({ variant }: SignOutButtonProps) {
  return (
    <form action={signOutAction}>
      <button
        type="submit"
        title={variant === "sidebar" ? "Sair" : undefined}
        className={cn(
          "outline-none focus-visible:ring-2 focus-visible:ring-ring",
          variantClasses[variant],
        )}
      >
        <LogOut className="size-5 shrink-0" aria-hidden="true" />
        <span className={cn(variant === "sidebar" && "md:max-lg:sr-only")}>Sair</span>
      </button>
    </form>
  );
}
