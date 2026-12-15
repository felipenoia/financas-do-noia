import { Archive, ChevronRight, Landmark } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountForm } from "@/features/accounts/components/account-form";
import { listAccountsWithBalances, type AccountRow } from "@/features/accounts/queries";
import { ACCOUNT_TYPE_LABELS } from "@/features/accounts/schemas";

export const metadata: Metadata = { title: navItems.accounts.label };

// Contas bancárias (Fase 7): saldo atual de cada conta, total das ativas,
// contas arquivadas à parte e cadastro de conta nova.
export default function AccountsPage() {
  return (
    <>
      <PageHeader
        title={navItems.accounts.label}
        description="Onde seu dinheiro está: bancos, poupança, carteira."
      />
      <div className="grid max-w-3xl gap-6">
        <Suspense fallback={<Skeleton className="h-48 w-full rounded-2xl" />}>
          <AccountOverview />
        </Suspense>
        <SectionCard
          title="Nova conta"
          description="Informe o saldo que a conta tinha numa data. Não pedimos nem guardamos senhas do banco."
        >
          <AccountForm />
        </SectionCard>
      </div>
    </>
  );
}

async function AccountOverview() {
  const accounts = await listAccountsWithBalances();
  const active = accounts.filter((account) => !account.archived);
  const archived = accounts.filter((account) => account.archived);

  return (
    <div className="flex flex-col gap-6">
      {active.length === 0 ? (
        <section className="flex items-start gap-3 rounded-2xl border border-dashed bg-card/40 p-5">
          <Landmark className="mt-0.5 size-5 shrink-0 text-income" aria-hidden="true" />
          <div>
            <h2 className="font-semibold">Cadastre sua primeira conta</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Com uma conta cadastrada, você já pode registrar receitas e despesas pelo botão Novo
              lançamento.
            </p>
          </div>
        </section>
      ) : (
        <>
          <section
            aria-label="Saldo total das contas"
            className="rounded-2xl border bg-card p-5 md:p-6"
          >
            <p className="text-sm text-muted-foreground">Saldo total</p>
            <MoneyText
              cents={active.reduce((sum, account) => sum + account.balanceCents, 0)}
              tone="auto"
              className="mt-1 block text-3xl tracking-tight"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {active.length === 1 ? "1 conta ativa" : `${active.length} contas ativas`}
            </p>
          </section>
          <AccountList label="Suas contas" accounts={active} />
        </>
      )}

      {archived.length > 0 ? (
        <details className="group rounded-2xl border bg-card/40">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Archive className="size-4" aria-hidden="true" />
            Arquivadas ({archived.length})
            <ChevronRight
              className="ml-auto size-4 transition-transform group-open:rotate-90"
              aria-hidden="true"
            />
          </summary>
          <div className="px-2 pb-2">
            <AccountList label="Contas arquivadas" accounts={archived} />
          </div>
        </details>
      ) : null}
    </div>
  );
}

function AccountList({ label, accounts }: { label: string; accounts: AccountRow[] }) {
  return (
    <ul aria-label={label} className="overflow-hidden rounded-2xl border bg-card">
      {accounts.map((account) => (
        <li key={account.id} className="border-b last:border-b-0">
          <Link
            href={`/contas/${account.id}`}
            className="flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-secondary/60 focus-visible:bg-secondary/60"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary">
              <Landmark className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{account.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {[account.bankName, ACCOUNT_TYPE_LABELS[account.type]].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <MoneyText cents={account.balanceCents} tone="auto" className="text-sm" />
              <span className="text-xs text-muted-foreground">saldo atual</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
