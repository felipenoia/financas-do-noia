import "server-only";
import { todayIso } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ImportBatchItem = {
  id: string;
  fileName: string;
  fileType: "ofx" | "csv";
  accountName: string;
  /** Dia da importação em São Paulo (AAAA-MM-DD). */
  importedOn: string;
  periodStart: string | null;
  periodEnd: string | null;
  rowsImported: number;
  rowsSkipped: number;
  undoneOn: string | null;
  rowsRemovedOnUndo: number;
  rowsKeptOnUndo: number;
};

const HISTORY_LIMIT = 50;

/** Últimas importações do usuário (o RLS limita ao dono). */
export async function listImportBatches(): Promise<ImportBatchItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("import_batches")
    .select(
      "id, file_name, file_type, created_at, period_start, period_end, rows_imported, rows_skipped, undone_at, rows_removed_on_undo, rows_kept_on_undo, account:accounts!import_batches_account_id_user_id_fkey(name)",
    )
    .not("account_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) throw new Error("Não foi possível carregar o histórico de importações.");
  return data.map((row) => ({
    id: row.id,
    fileName: row.file_name,
    fileType: row.file_type === "csv" ? "csv" : "ofx",
    accountName: row.account?.name ?? "",
    importedOn: todayIso(new Date(row.created_at)),
    periodStart: row.period_start,
    periodEnd: row.period_end,
    rowsImported: row.rows_imported,
    rowsSkipped: row.rows_skipped,
    undoneOn: row.undone_at ? todayIso(new Date(row.undone_at)) : null,
    rowsRemovedOnUndo: row.rows_removed_on_undo ?? 0,
    rowsKeptOnUndo: row.rows_kept_on_undo ?? 0,
  }));
}
