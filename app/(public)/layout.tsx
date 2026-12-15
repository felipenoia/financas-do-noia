import { Brand } from "@/components/layout/brand";

// Telas sem login: formulário centralizado, logo e slogan (seção 8).
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Brand className="mb-8 justify-center" />
        <div className="rounded-2xl border bg-card p-6 shadow-lg shadow-black/20 sm:p-8">
          {children}
        </div>
      </div>
    </main>
  );
}
