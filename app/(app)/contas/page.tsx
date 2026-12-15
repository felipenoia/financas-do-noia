import { Landmark } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateAccountForm } from "@/features/accounts/components/create-account-form";
import { listAccounts } from "@/features/accounts/queries";
import { ACCOUNT_TYPE_LABELS } from "@/features/accounts/schemas";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: navItems.accounts.label };

// Versão mínima (D-38): cadastrar e listar. Saldo por conta, edição,
// arquivamento e transferências chegam na Fase 7.
export default function AccountsPage() {
  return (
    <>
      <PageHeader
        title={navItems.accounts.label}
        description="Onde seu dinheiro está: bancos, poupança, carteira."
      />
      <div className="grid max-w-3xl gap-6">
        <Suspense fallback={<Skeleton className="h-40 w-full rounded-2xl" />}>
          <AccountList />
        </Suspense>
        <SectionCard
          title="Nova conta"
          description="Informe o saldo que a conta tinha numa data. Não pedimos nem guardamos senhas do banco."
        >
          <CreateAccountForm />
        </SectionCard>
      </div>
    </>
  );
}

async function AccountList() {
  const accounts = await listAccounts();
  if (accounts.length === 0) {
    return (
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
    );
  }
  return (
    <ul aria-label="Suas contas" className="overflow-hidden rounded-2xl border bg-card">
      {accounts.map((account) => (
        <li key={account.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary">
            <Landmark className="size-4 text-muted-foreground" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{account.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[account.bankName, ACCOUNT_TYPE_LABELS[account.type]].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <MoneyText cents={account.initialBalanceCents} className="text-sm" />
            <p className="text-xs text-muted-foreground">
              inicial em {formatDate(account.initialBalanceDate)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
