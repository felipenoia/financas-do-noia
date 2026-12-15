import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryManager } from "@/features/categories/components/category-manager";
import { listCategories } from "@/features/categories/queries";

export const metadata: Metadata = { title: "Categorias" };

export default function CategoriesPage() {
  return (
    <>
      <Link
        href="/configuracoes"
        className="mb-3 inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Configurações
      </Link>
      <PageHeader
        title="Categorias"
        description="Crie categorias suas, renomeie, mude a cor ou arquive as que não usa."
      />
      <div className="max-w-2xl">
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
          <Categories />
        </Suspense>
      </div>
    </>
  );
}

async function Categories() {
  return <CategoryManager categories={await listCategories()} />;
}
