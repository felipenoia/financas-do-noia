import type { Metadata } from "next";
import { Suspense } from "react";
import { navItems } from "@/components/layout/nav-items";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ImportHistory } from "@/features/import/components/import-history";
import { ImportWizard } from "@/features/import/components/import-wizard";
import { listImportBatches } from "@/features/import/queries";
import { listCards } from "@/features/cards/queries";
import { getTransactionFormOptions } from "@/features/transactions/queries";

export const metadata: Metadata = { title: navItems.import.label };

// Importação de extratos bancários (Fase 8) e de faturas de cartão (Fase 10):
// arquivo, colunas, prévia e confirmação; histórico com desfazer. Sem conexão
// com bancos nem senhas.
type ImportPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function ImportPage({ searchParams }: ImportPageProps) {
  return (
    <>
      <PageHeader
        title={navItems.import.label}
        description="Traga movimentações de contas e faturas de cartão em arquivos OFX ou CSV. Nada é salvo antes da sua confirmação."
      />
      <div className="grid max-w-4xl grid-cols-1 gap-8">
        <Suspense fallback={<Skeleton className="h-56 w-full rounded-2xl" />}>
          <Wizard searchParams={searchParams} />
        </Suspense>
        <HowTo />
        <Suspense fallback={<Skeleton className="h-40 w-full rounded-2xl" />}>
          <HistorySection />
        </Suspense>
      </div>
    </>
  );
}

async function Wizard({ searchParams }: ImportPageProps) {
  const [options, cards, params] = await Promise.all([
    getTransactionFormOptions(),
    listCards(),
    searchParams,
  ]);
  // ?destino=card:<id> vem do botão "Importar fatura" do cartão.
  const target = typeof params.destino === "string" ? params.destino : undefined;
  return (
    <ImportWizard
      accounts={options.accounts}
      cards={cards.filter((card) => !card.archived).map(({ id, name }) => ({ id, name }))}
      categories={options.categories}
      initialTarget={target}
    />
  );
}

async function HistorySection() {
  return <ImportHistory batches={await listImportBatches()} />;
}

function HowTo() {
  return (
    <details className="rounded-2xl border bg-card/40 px-5 py-4 text-sm">
      <summary className="cursor-pointer font-medium">Como baixar o extrato no seu banco</summary>
      <div className="mt-3 flex flex-col gap-2 text-muted-foreground">
        <p>
          No aplicativo ou no site do banco, procure a opção de extrato e escolha exportar ou salvar
          como <strong className="text-foreground">OFX</strong> (às vezes chamado de
          &quot;Money&quot; ou &quot;Quicken&quot;). Se o banco não oferecer OFX, use{" "}
          <strong className="text-foreground">CSV</strong> ou planilha salva como CSV.
        </p>
        <p>
          O OFX é o formato mais confiável: cada movimentação vem com um identificador do banco, e
          importar o mesmo período de novo não duplica nada.
        </p>
        <p>Não pedimos nem guardamos senhas bancárias. O arquivo é lido e descartado.</p>
      </div>
    </details>
  );
}
