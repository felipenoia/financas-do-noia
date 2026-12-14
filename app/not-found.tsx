import { SearchX } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg items-center px-4">
      <EmptyState
        className="w-full"
        icon={SearchX}
        title="Página não encontrada"
        description="O endereço que você abriu não existe ou foi movido."
        action={
          <Link href="/painel" className={buttonVariants({ size: "lg", className: "px-4" })}>
            Ir para o painel
          </Link>
        }
      />
    </main>
  );
}
