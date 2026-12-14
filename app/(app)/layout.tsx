import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";

// Layout da área logada. A proteção por login (proxy.ts) entra na Fase 4.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh md:pl-[4.5rem] lg:pl-64">
      <AppSidebar />
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 md:px-8 md:pt-8 md:pb-12">
        {children}
      </main>
      <MobileNav />
    </div>
  );
}
