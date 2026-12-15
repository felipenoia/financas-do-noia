"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { GENERIC_ERROR } from "@/features/auth/errors";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { decodeStatement, type SkippedLine, type StatementRow } from "./normalize";
import { looksLikeOfx, parseOfx } from "./parsers/ofx";
import {
  applyCsvMapping,
  columnCount,
  readCsvTable,
  suggestCsvMapping,
  type CsvMapping,
} from "./parsers/csv";
import { buildCardPreview, type CardImportPreview } from "./card-preview";
import { buildPreview, dedupeHash, sha256Hex, type ImportPreview } from "./preview";
import {
  confirmCardImportSchema,
  confirmImportSchema,
  csvMappingSchema,
  csvPreferencesSchema,
  MAX_FILE_BYTES,
  MAX_IMPORT_ROWS,
} from "./schemas";

// Importação de extratos (Fase 8). A prévia só lê; a gravação acontece na
// confirmação, de uma vez, pela função confirm_import do banco (RLS ativo).

export type PreviewResult =
  | { status: "error"; message: string }
  | {
      status: "mapping";
      fileName: string;
      /** Rótulo de cada coluna (cabeçalho do arquivo ou "Coluna N"). */
      columns: string[];
      /** Primeiras linhas depois do cabeçalho, para conferir. */
      sample: string[][];
      mapping: CsvMapping;
    }
  | { status: "preview"; preview: ImportPreview }
  | { status: "card-preview"; preview: CardImportPreview };

export type ImportActionResult = { ok: boolean; message: string };

const SAMPLE_ROWS = 5;

async function requireUserId() {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return { supabase, userId: typeof userId === "string" ? userId : null };
}

function revalidateImportPages() {
  revalidatePath("/importar");
  revalidatePath("/painel");
  revalidatePath("/movimentacoes");
  revalidatePath("/contas", "layout");
  revalidatePath("/cartoes", "layout");
  revalidatePath("/relatorios");
}

/** Destino do extrato: "account:<id>" (conta) ou "card:<id>" (cartão). */
function parseTarget(
  value: FormDataEntryValue | null,
): { kind: "account" | "card"; id: string } | null {
  if (typeof value !== "string") return null;
  const [kind, id] = value.split(":");
  if ((kind !== "account" && kind !== "card") || !z.uuid().safeParse(id).success || !id)
    return null;
  return { kind, id };
}

/** Lê o mapeamento salvo para a conta (ou o cartão), se houver e for válido. */
function savedMapping(preferences: unknown, accountId: string): CsvMapping | null {
  if (typeof preferences !== "object" || preferences === null) return null;
  const parsed = csvPreferencesSchema.safeParse(
    (preferences as Record<string, unknown>).csvMappings,
  );
  return parsed.success ? (parsed.data[accountId] ?? null) : null;
}

/**
 * Lê o arquivo e devolve a prévia (ou, no CSV sem mapeamento confirmado, as
 * colunas para o usuário mapear). Nada é gravado.
 */
export async function previewImportAction(formData: FormData): Promise<PreviewResult> {
  const target = parseTarget(formData.get("target"));
  const file = formData.get("file");
  const mappingText = formData.get("mapping");

  if (!target) {
    return { status: "error", message: "Escolha a conta ou o cartão do extrato." };
  }
  const accountId = target.id;
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Escolha um arquivo OFX ou CSV." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { status: "error", message: "O arquivo passa de 4 MB. Exporte um período menor." };
  }

  const { supabase, userId } = await requireUserId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED_MESSAGE };

  const [{ data: account }, { data: profile }] = await Promise.all([
    target.kind === "account"
      ? supabase.from("accounts").select("id, name, archived_at").eq("id", target.id).maybeSingle()
      : supabase.from("cards").select("id, name, archived_at").eq("id", target.id).maybeSingle(),
    supabase.from("profiles").select("preferences").eq("id", userId).maybeSingle(),
  ]);
  if (!account) {
    return {
      status: "error",
      message: target.kind === "account" ? "Conta não encontrada." : "Cartão não encontrado.",
    };
  }
  if (account.archived_at) {
    return {
      status: "error",
      message:
        target.kind === "account"
          ? "Esta conta está arquivada. Reative-a para importar."
          : "Este cartão está arquivado. Reative-o para importar.",
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = decodeStatement(bytes);
  const fileName = file.name.slice(0, 255) || "extrato";
  const isOfx = /\.ofx$/i.test(fileName) || looksLikeOfx(text);

  let rows: StatementRow[];
  let skipped: SkippedLine[];
  let mapping: CsvMapping | null = null;

  if (isOfx) {
    ({ rows, skipped } = parseOfx(text));
    if (rows.length === 0 && skipped.length === 0) {
      return { status: "error", message: "Não encontramos movimentações neste OFX." };
    }
  } else {
    const table = readCsvTable(text);
    if (table.rows.length === 0 || columnCount(table) < 2) {
      return {
        status: "error",
        message: "Não conseguimos ler este arquivo. Envie um OFX ou um CSV com colunas.",
      };
    }
    if (typeof mappingText !== "string" || mappingText === "") {
      const suggested = savedMapping(profile?.preferences, accountId) ?? suggestCsvMapping(table);
      const columns = Array.from({ length: columnCount(table) }, (_, index) => {
        const label = suggested.headerRow >= 0 ? table.rows[suggested.headerRow]?.[index] : "";
        return label ? label : `Coluna ${index + 1}`;
      });
      return {
        status: "mapping",
        fileName,
        columns,
        sample: table.rows.slice(suggested.headerRow + 1, suggested.headerRow + 1 + SAMPLE_ROWS),
        mapping: suggested,
      };
    }
    let parsedMapping: unknown;
    try {
      parsedMapping = JSON.parse(mappingText);
    } catch {
      parsedMapping = null;
    }
    const checked = csvMappingSchema.safeParse(parsedMapping);
    if (!checked.success) return { status: "error", message: "Confira o mapeamento das colunas." };
    mapping = checked.data;
    ({ rows, skipped } = applyCsvMapping(table, mapping));
  }

  if (rows.length === 0) {
    return {
      status: "error",
      message: isOfx
        ? "Nenhuma movimentação válida no arquivo."
        : "Nenhuma linha virou movimentação. Confira as colunas de data e valor.",
    };
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    return {
      status: "error",
      message: `O arquivo tem ${rows.length} movimentações; o máximo é ${MAX_IMPORT_ROWS}. Exporte um período menor.`,
    };
  }

  try {
    if (target.kind === "card") {
      const preview = await buildCardPreview({
        cardId: target.id,
        cardName: account.name,
        fileName,
        fileType: isOfx ? "ofx" : "csv",
        fileSha256: sha256Hex(bytes),
        mapping,
        rows,
        skipped,
      });
      return { status: "card-preview", preview };
    }
    const preview = await buildPreview({
      accountId,
      accountName: account.name,
      fileName,
      fileType: isOfx ? "ofx" : "csv",
      fileSha256: sha256Hex(bytes),
      mapping,
      rows,
      skipped,
    });
    return { status: "preview", preview };
  } catch {
    return { status: "error", message: GENERIC_ERROR };
  }
}

/** Grava as linhas escolhidas na prévia, de uma vez (tudo ou nada). */
export async function confirmImportAction(
  input: unknown,
): Promise<ImportActionResult & { imported?: number }> {
  const parsed = confirmImportSchema.safeParse(input);
  if (!parsed.success) {
    const missingCategory = parsed.error.issues.some((issue) => issue.path.at(-1) === "categoryId");
    return {
      ok: false,
      message: missingCategory
        ? "Escolha a categoria de todas as linhas marcadas."
        : "Confira as linhas da prévia: há valores inválidos.",
    };
  }
  const data = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const rows = data.rows.map((row) => ({
    type: row.amountCents > 0 ? "income" : "expense",
    amount_cents: Math.abs(row.amountCents),
    description: row.description,
    occurred_on: row.date,
    category_id: row.categoryId,
    external_id: row.externalId,
    dedupe_hash: dedupeHash(row),
  }));

  const { error } = await supabase.rpc("confirm_import", {
    p_account_id: data.accountId,
    p_file_name: data.fileName,
    p_file_type: data.fileType,
    p_file_sha256: data.fileSha256,
    p_rows_total: data.rowsTotal,
    p_rows: rows,
  });
  if (error) {
    const message =
      error.code === "23505"
        ? "Algumas movimentações deste arquivo já estão nesta conta. Leia o arquivo de novo para atualizar a prévia."
        : error.code === "23514" || error.code === "23503"
          ? "Conta arquivada ou categoria inválida. Atualize a página e tente de novo."
          : GENERIC_ERROR;
    return { ok: false, message };
  }

  // Guarda o mapeamento do CSV para o próximo arquivo desta conta.
  if (data.mapping) await saveMapping(supabase, userId, data.accountId, data.mapping);

  revalidateImportPages();
  const count = data.rows.length;
  return {
    ok: true,
    imported: count,
    message: count === 1 ? "1 movimentação importada." : `${count} movimentações importadas.`,
  };
}

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Guarda o mapeamento de colunas do CSV no perfil, por conta ou cartão. */
async function saveMapping(
  supabase: ServerClient,
  userId: string,
  targetId: string,
  mapping: CsvMapping,
) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("preferences")
    .eq("id", userId)
    .maybeSingle();
  const preferences =
    typeof profile?.preferences === "object" &&
    profile.preferences !== null &&
    !Array.isArray(profile.preferences)
      ? profile.preferences
      : {};
  const current = csvPreferencesSchema.safeParse(preferences.csvMappings);
  await supabase
    .from("profiles")
    .update({
      preferences: {
        ...preferences,
        csvMappings: { ...(current.success ? current.data : {}), [targetId]: mapping },
      },
    })
    .eq("id", userId);
}

const CARD_IMPORT_MESSAGES: Record<string, string> = {
  "Todas as linhas deste extrato já estão no cartão.":
    "Todas as linhas marcadas já estão no cartão. Nada foi importado.",
  "A compra escolhida para a parcela não foi encontrada.":
    "Uma compra do cartão mudou depois da prévia. Leia o arquivo de novo.",
  "A parcela não completa a compra escolhida.":
    "Uma compra do cartão mudou depois da prévia. Leia o arquivo de novo.",
  "Cartão arquivado não recebe novos lançamentos.":
    "Este cartão está arquivado. Reative-o para importar.",
};

/**
 * Grava o extrato de cartão escolhido na prévia, de uma vez (tudo ou nada).
 * O banco repete as checagens de identificador e de parcela conhecida (R3).
 */
export async function confirmCardImportAction(
  input: unknown,
): Promise<ImportActionResult & { imported?: number }> {
  const parsed = confirmCardImportSchema.safeParse(input);
  if (!parsed.success) {
    const missingCategory = parsed.error.issues.some((issue) => issue.path.at(-1) === "categoryId");
    return {
      ok: false,
      message: missingCategory
        ? "Escolha a categoria de todas as linhas marcadas."
        : "Confira as linhas da prévia: há valores inválidos.",
    };
  }
  const data = parsed.data;

  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const rows = data.rows.map((row) => ({
    action: row.action,
    amount_cents: row.amountCents,
    description: row.description,
    posted_on: row.date,
    category_id: row.categoryId,
    external_id: row.externalId,
    dedupe_hash: dedupeHash({
      date: row.date,
      amountCents: row.action === "refund" ? -row.amountCents : row.amountCents,
      description: row.description,
    }),
    installment_number: row.installmentNumber,
    installment_count: row.installmentCount,
    purchase_id: row.purchaseId,
  }));

  const { data: result, error } = await supabase.rpc("confirm_card_import", {
    p_card_id: data.cardId,
    p_invoice_month: `${data.invoiceMonth}-01`,
    p_file_name: data.fileName,
    p_file_type: data.fileType,
    p_file_sha256: data.fileSha256,
    p_rows_total: data.rowsTotal,
    p_rows: rows,
  });
  if (error) {
    const known = CARD_IMPORT_MESSAGES[error.message];
    const message =
      known ??
      (error.code === "23514" || error.code === "23503"
        ? "Cartão arquivado ou categoria inválida. Atualize a página e tente de novo."
        : GENERIC_ERROR);
    return { ok: false, message };
  }

  if (data.mapping) await saveMapping(supabase, userId, data.cardId, data.mapping);

  revalidateImportPages();
  const summary = result?.[0];
  const created = summary?.created ?? 0;
  const linked = summary?.linked ?? 0;
  const skippedRows = summary?.skipped ?? 0;
  const parts = [
    created > 0 || linked === 0
      ? created === 1
        ? "1 lançamento importado"
        : `${created} lançamentos importados`
      : null,
    linked > 0
      ? linked === 1
        ? "1 parcela ligada à compra que já existia"
        : `${linked} parcelas ligadas às compras que já existiam`
      : null,
    skippedRows > 0
      ? skippedRows === 1
        ? "1 já estava no cartão"
        : `${skippedRows} já estavam no cartão`
      : null,
  ].filter(Boolean);
  return { ok: true, imported: created + linked, message: `${parts.join(", ")}.` };
}

const batchIdSchema = z.uuid();
const BATCH_NOT_FOUND = "Importação não encontrada ou já desfeita.";

/** Desfaz uma importação, preservando as linhas que o usuário alterou (R6). */
export async function undoImportAction(batchId: string): Promise<ImportActionResult> {
  if (!batchIdSchema.safeParse(batchId).success) return { ok: false, message: BATCH_NOT_FOUND };
  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data: batch } = await supabase
    .from("import_batches")
    .select("card_id")
    .eq("id", batchId)
    .maybeSingle();
  const { data, error } = await supabase.rpc("undo_import", { p_batch_id: batchId });
  if (error)
    return { ok: false, message: error.code === "P0002" ? BATCH_NOT_FOUND : GENERIC_ERROR };
  const result = data?.[0];
  revalidateImportPages();
  const removed = result?.removed ?? 0;
  const kept = result?.kept ?? 0;
  return {
    ok: true,
    message:
      kept > 0
        ? `${removed} removidas, ${kept} mantidas porque ${
            batch?.card_id ? "você as alterou ou outro extrato as usa" : "você as alterou"
          }.`
        : `Importação desfeita: ${removed} removidas.`,
  };
}

/** Depois de desfazer, remove também as linhas mantidas por terem sido alteradas. */
export async function removeKeptRowsAction(batchId: string): Promise<ImportActionResult> {
  if (!batchIdSchema.safeParse(batchId).success) return { ok: false, message: BATCH_NOT_FOUND };
  const { supabase, userId } = await requireUserId();
  if (!userId) return { ok: false, message: SESSION_EXPIRED_MESSAGE };

  const { data, error } = await supabase.rpc("remove_kept_import_rows", { p_batch_id: batchId });
  if (error) return { ok: false, message: GENERIC_ERROR };
  revalidateImportPages();
  return { ok: true, message: `${data ?? 0} movimentações mantidas foram removidas.` };
}
