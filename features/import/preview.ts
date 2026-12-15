import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  findDuplicates,
  suggestCategories,
  type DuplicateMatch,
  type ExistingMovement,
} from "./dedupe";
import { normalizeDescription, type SkippedLine, type StatementRow } from "./normalize";
import type { CsvMapping } from "./parsers/csv";

// Monta a prévia: compara as linhas lidas com o que já existe na conta
// (duplicidade) e com o histórico do usuário (categoria). Só leituras.

export type PreviewRow = StatementRow & {
  kind: "income" | "expense";
  categoryId: string | null;
  duplicate: DuplicateMatch | null;
  /** Começa desmarcada quando é duplicata certa ou provável. */
  selected: boolean;
};

export type ImportPreview = {
  accountId: string;
  accountName: string;
  fileName: string;
  fileType: "ofx" | "csv";
  fileSha256: string;
  mapping: CsvMapping | null;
  /** Linhas lidas mais as ignoradas na leitura. */
  rowsTotal: number;
  rows: PreviewRow[];
  skipped: SkippedLine[];
  /** Data em que o mesmo arquivo já foi importado nesta conta (e não desfeito). */
  repeatedFileOn: string | null;
};

const LOAD_ERROR = "Não foi possível montar a prévia. Tente novamente.";
const EXISTING_LIMIT = 20_000;

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Hash de duplicidade guardado em cada linha importada (data, valor e descrição). */
export function dedupeHash(row: {
  date: string;
  amountCents: number;
  description: string;
}): string {
  return createHash("sha256")
    .update(`${row.date}|${row.amountCents}|${normalizeDescription(row.description)}`)
    .digest("hex");
}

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

export async function buildPreview(input: {
  accountId: string;
  accountName: string;
  fileName: string;
  fileType: "ofx" | "csv";
  fileSha256: string;
  mapping: CsvMapping | null;
  rows: StatementRow[];
  skipped: SkippedLine[];
}): Promise<ImportPreview> {
  const supabase = await createSupabaseServerClient();
  const dates = input.rows.map((row) => row.date).sort();
  const first = shiftDays(dates[0] ?? "2000-01-01", -2);
  const last = shiftDays(dates[dates.length - 1] ?? "2000-01-01", 2);
  const externalIds = [
    ...new Set(input.rows.flatMap((row) => (row.externalId ? [row.externalId] : []))),
  ];

  const [period, history, batches, categories, ...byExternalId] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "id, type, amount_cents, description, occurred_on, external_id, account_id, destination_account_id",
      )
      .or(`account_id.eq.${input.accountId},destination_account_id.eq.${input.accountId}`)
      .gte("occurred_on", first)
      .lte("occurred_on", last)
      .limit(EXISTING_LIMIT),
    supabase
      .from("transactions")
      .select("description, category_id, type")
      .in("type", ["income", "expense"])
      .not("category_id", "is", null)
      .order("occurred_on", { ascending: false })
      .limit(2000),
    supabase
      .from("import_batches")
      .select("created_at")
      .eq("account_id", input.accountId)
      .eq("file_sha256", input.fileSha256)
      .is("undone_at", null)
      .order("created_at", { ascending: false })
      .limit(1),
    supabase.from("categories").select("id, kind").is("archived_at", null),
    ...chunks(externalIds, 200).map((ids) =>
      supabase
        .from("transactions")
        .select("id, external_id")
        .eq("account_id", input.accountId)
        .in("external_id", ids),
    ),
  ]);
  for (const result of [period, history, batches, categories, ...byExternalId]) {
    if (result.error) throw new Error(LOAD_ERROR);
  }

  const existing: ExistingMovement[] = (period.data ?? []).map((item) => {
    const entering = item.destination_account_id === input.accountId || item.type === "income";
    return {
      id: item.id,
      date: item.occurred_on,
      signedCents: entering ? item.amount_cents : -item.amount_cents,
      description: item.description,
      externalId: item.external_id,
    };
  });
  for (const result of byExternalId) {
    for (const item of result.data ?? []) {
      existing.push({
        id: item.id,
        date: "",
        signedCents: 0,
        description: "",
        externalId: item.external_id,
      });
    }
  }

  const activeCategories = new Map((categories.data ?? []).map((item) => [item.id, item.kind]));
  const suggestions = suggestCategories(
    input.rows,
    (history.data ?? []).flatMap((item) =>
      item.category_id && (item.type === "income" || item.type === "expense")
        ? [{ description: item.description, categoryId: item.category_id, kind: item.type }]
        : [],
    ),
  );
  const duplicates = findDuplicates(input.rows, existing);

  const rows = input.rows.map((row, index): PreviewRow => {
    const kind = row.amountCents > 0 ? "income" : "expense";
    const suggested = suggestions[index] ?? null;
    const duplicate = duplicates[index] ?? null;
    return {
      ...row,
      kind,
      categoryId: suggested && activeCategories.get(suggested) === kind ? suggested : null,
      duplicate,
      selected: duplicate === null || duplicate.level === "possible",
    };
  });

  const repeated = batches.data?.[0]?.created_at ?? null;
  return {
    accountId: input.accountId,
    accountName: input.accountName,
    fileName: input.fileName,
    fileType: input.fileType,
    fileSha256: input.fileSha256,
    mapping: input.mapping,
    rowsTotal: input.rows.length + input.skipped.length,
    rows,
    skipped: input.skipped,
    repeatedFileOn: repeated,
  };
}
