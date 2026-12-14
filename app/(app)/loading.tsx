import { Skeleton } from "@/components/ui/skeleton";

// Carregamento no formato do conteúdo, nunca tela em branco (seção 8).
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <Skeleton className="mb-2 h-8 w-48" />
      <Skeleton className="mb-8 h-4 w-72" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </div>
  );
}
