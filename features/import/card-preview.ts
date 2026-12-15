import "server-only";
import { addMonths, formatMonthLong, monthKeyOf, type MonthKey } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  classifyCardRows,
  type ClassifiedCardRow,
  type KnownCardLine,
  type KnownPurchase,
} from "./card-matching";
import { suggestCategories } from "./dedupe";
import type { SkippedLine, StatementRow } from "./normalize";
import type { CsvMapping } from "./parsers/csv";

// Prévia do extrato de cartão (Fase 10, R3): compara as linhas lidas com as
// compras e lançamentos do cartão. Só leituras; nada é gravado aqui.

export type CardPreviewRow = StatementRow &
  ClassifiedCardRow & {
    /** Descrição sugerida: na parcela, sem o "03/10". */
    suggestedDescription: string;
    categoryId: string | null;
    selected: boolean;
  };

export type CardImportPreview = {
  cardId: string;
  cardName: string;
  fileName: string;
  fileType: "ofx" | "csv";
  fileSha256: string;
  mapping: CsvMapping | null;
  rowsTotal: number;
  rows: CardPreviewRow[];
  skipped: SkippedLine[];
  repeatedFileOn: string | null;
  /** Fatura que recebe as linhas do extrato (o usuário pode trocar). */
  invoiceMonth: MonthKey;
  invoiceOptions: { month: MonthKey; label: string }[];
};

const LOAD_ERROR = "Não foi possível montar a prévia. Tente novamente.";
const PURCHASE_LIMIT = 2000;
const LINE_LIMIT = 20_000;

function shiftDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    result.push(items.slice(index, index + size));
  return result;
}

export async function buildCardPreview(input: {
  cardId: string;
  cardName: string;
  fileName: string;
  fileType: "ofx" | "csv";
  fileSha256: string;
  mapping: CsvMapping | null;
  rows: StatementRow[];
  skipped: SkippedLine[];
}): Promise<CardImportPreview> {
  const supabase = await createSupabaseServerClient();
  const dates = input.rows.map((row) => row.date).sort();
  const firstDate = dates[0] ?? "2000-01-01";
  const lastDate = dates[dates.length - 1] ?? "2000-01-01";
  const externalIds = [
    ...new Set(input.rows.flatMap((row) => (row.externalId ? [row.externalId] : []))),
  ];

  const [purchases, lines, batches, categories, cardHistory, accountHistory, month, ...byId] =
    await Promise.all([
      supabase
        .from("card_purchases")
        .select(
          "id, description, installment_count, lines:card_transactions(installment_number, amount_cents, kind)",
        )
        .eq("card_id", input.cardId)
        .eq("status", "active")
        .gte("installment_count", 2)
        .order("purchase_date", { ascending: false })
        .limit(PURCHASE_LIMIT),
      supabase
        .from("card_transactions")
        .select("posted_on, amount_cents, description")
        .eq("card_id", input.cardId)
        .eq("kind", "installment")
        .gte("posted_on", shiftDays(firstDate, -2))
        .lte("posted_on", shiftDays(lastDate, 2))
        .limit(LINE_LIMIT),
      supabase
        .from("import_batches")
        .select("created_at")
        .eq("card_id", input.cardId)
        .eq("file_sha256", input.fileSha256)
        .is("undone_at", null)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase.from("categories").select("id, kind").is("archived_at", null),
      supabase
        .from("card_transactions")
        .select("description, category_id")
        .not("category_id", "is", null)
        .order("posted_on", { ascending: false })
        .limit(2000),
      supabase
        .from("transactions")
        .select("description, category_id")
        .eq("type", "expense")
        .not("category_id", "is", null)
        .order("occurred_on", { ascending: false })
        .limit(2000),
      supabase.rpc("card_reference_month_for", { p_card_id: input.cardId, p_date: lastDate }),
      ...chunks(externalIds, 200).map((ids) =>
        supabase
          .from("card_transactions")
          .select("external_id")
          .eq("card_id", input.cardId)
          .in("external_id", ids),
      ),
    ]);
  for (const result of [
    purchases,
    lines,
    batches,
    categories,
    cardHistory,
    accountHistory,
    month,
    ...byId,
  ]) {
    if (result.error) throw new Error(LOAD_ERROR);
  }

  const known: KnownPurchase[] = (purchases.data ?? []).map((purchase) => ({
    id: purchase.id,
    description: purchase.description,
    installmentCount: purchase.installment_count,
    installments: purchase.lines.flatMap((line) =>
      line.kind === "installment" && line.installment_number !== null
        ? [{ number: line.installment_number, amountCents: line.amount_cents }]
        : [],
    ),
  }));
  const cardLines: KnownCardLine[] = (lines.data ?? []).map((line) => ({
    date: line.posted_on,
    amountCents: line.amount_cents,
    description: line.description,
  }));
  const knownIds = new Set(
    byId.flatMap((result) =>
      (result.data ?? []).flatMap((row) => (row.external_id ? [row.external_id] : [])),
    ),
  );

  const classified = classifyCardRows(input.rows, {
    externalIds: knownIds,
    purchases: known,
    lines: cardLines,
  });

  // Categorias sugeridas pelo histórico de despesas (do cartão e das contas).
  const expenseCategories = new Set(
    (categories.data ?? []).flatMap((item) => (item.kind === "expense" ? [item.id] : [])),
  );
  const history = [...(cardHistory.data ?? []), ...(accountHistory.data ?? [])].flatMap((item) =>
    item.category_id
      ? [{ description: item.description, categoryId: item.category_id, kind: "expense" as const }]
      : [],
  );
  const suggestions = suggestCategories(
    input.rows.map((row, index) => ({
      ...row,
      description: classified[index]?.installment?.base ?? row.description,
      amountCents: -1,
    })),
    history,
  );

  const rows = input.rows.flatMap((row, index): CardPreviewRow[] => {
    const item = classified[index];
    if (!item) return [];
    const suggested = suggestions[index] ?? null;
    const importable = item.action.kind !== "payment" && item.duplicate?.level !== "certain";
    return [
      {
        ...row,
        ...item,
        suggestedDescription: item.installment?.base ?? row.description,
        categoryId: suggested && expenseCategories.has(suggested) ? suggested : null,
        selected: importable,
      },
    ];
  });

  const invoiceMonth = monthKeyOf(month.data ?? `${lastDate.slice(0, 7)}-01`);
  const invoiceOptions = [-3, -2, -1, 0, 1].map((offset) => {
    const option = addMonths(invoiceMonth, offset);
    return { month: option, label: `Fatura de ${formatMonthLong(option)}` };
  });

  return {
    cardId: input.cardId,
    cardName: input.cardName,
    fileName: input.fileName,
    fileType: input.fileType,
    fileSha256: input.fileSha256,
    mapping: input.mapping,
    rowsTotal: input.rows.length + input.skipped.length,
    rows,
    skipped: input.skipped,
    repeatedFileOn: batches.data?.[0]?.created_at ?? null,
    invoiceMonth,
    invoiceOptions,
  };
}
