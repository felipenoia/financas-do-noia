import Papa from "papaparse";
import {
  cleanDescription,
  normalizeDescription,
  parseStatementAmount,
  parseStatementDate,
  type SkippedLine,
  type StatementRow,
} from "../normalize";

// Leitura de CSV com Papa Parse (aspas, separadores e quebras de linha) e
// conversão pelo mapeamento de colunas confirmado pelo usuário.

export type CsvTable = { rows: string[][] };

/** Qual coluna é o quê. Índices começam em 0; headerRow -1 = sem cabeçalho. */
export type CsvMapping = {
  headerRow: number;
  date: number;
  description: number;
} & (
  { amountMode: "single"; amount: number } | { amountMode: "split"; credit: number; debit: number }
);

export function readCsvTable(text: string): CsvTable {
  const result = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  const rows = result.data
    .filter((row): row is string[] => Array.isArray(row))
    .map((row) => row.map((cell) => (typeof cell === "string" ? cell.trim() : "")));
  return { rows };
}

export function columnCount(table: CsvTable): number {
  return table.rows.reduce((max, row) => Math.max(max, row.length), 0);
}

const HEADER_HINTS = {
  date: /^(data|date|dt)\b|data (do )?(lancamento|movimento)/,
  description: /descri|historico|lancamento|memo|estabelecimento|detalhe/,
  amount: /^valor|amount|^quantia/,
  credit: /credito|entrada/,
  debit: /debito|saida/,
};

/** Sugere o mapeamento olhando o cabeçalho e, sem ele, o conteúdo das colunas. */
export function suggestCsvMapping(table: CsvTable): CsvMapping {
  const columns = columnCount(table);
  const normalized = table.rows.slice(0, 15).map((row) => row.map(normalizeDescription));
  const headerRow = normalized.findIndex(
    (row) =>
      row.some((cell) => HEADER_HINTS.date.test(cell)) &&
      row.some((cell) => HEADER_HINTS.amount.test(cell) || HEADER_HINTS.credit.test(cell)),
  );
  const header = headerRow >= 0 ? (normalized[headerRow] ?? []) : [];
  const find = (pattern: RegExp, except: number[] = []) =>
    header.findIndex((cell, index) => !except.includes(index) && pattern.test(cell));

  const body = table.rows.slice(headerRow + 1, headerRow + 51);
  const share = (column: number, test: (cell: string) => boolean) =>
    body.length === 0 ? 0 : body.filter((row) => test(row[column] ?? "")).length / body.length;
  const indexes = Array.from({ length: columns }, (_, index) => index);
  const best = (score: (column: number) => number, except: number[] = []) =>
    indexes
      .filter((index) => !except.includes(index))
      .reduce(
        (top, index) => (score(index) > score(top) ? index : top),
        indexes.find((index) => !except.includes(index)) ?? 0,
      );

  let date = find(HEADER_HINTS.date);
  if (date < 0) date = best((column) => share(column, (cell) => parseStatementDate(cell) !== null));

  const credit = find(HEADER_HINTS.credit, [date]);
  const debit = find(HEADER_HINTS.debit, [date, credit]);
  let amount = find(HEADER_HINTS.amount, [date, credit, debit]);
  if (amount < 0 && credit >= 0 && debit >= 0) {
    const description = pickDescription(find(HEADER_HINTS.description, [date, credit, debit]), [
      date,
      credit,
      debit,
    ]);
    return { headerRow, date, description, amountMode: "split", credit, debit };
  }
  if (amount < 0) {
    amount = best(
      (column) =>
        share(
          column,
          (cell) => parseStatementAmount(cell) !== null && parseStatementDate(cell) === null,
        ),
      [date],
    );
  }
  return {
    headerRow,
    date,
    description: pickDescription(find(HEADER_HINTS.description, [date, amount]), [date, amount]),
    amountMode: "single",
    amount,
  };

  function pickDescription(found: number, except: number[]): number {
    if (found >= 0) return found;
    const averageLength = (column: number) =>
      body.reduce((sum, row) => sum + (row[column] ?? "").length, 0) / Math.max(body.length, 1);
    return best(
      (column) =>
        share(column, (cell) => parseStatementAmount(cell) === null) > 0.5
          ? averageLength(column)
          : 0,
      except,
    );
  }
}

/** Converte as linhas do CSV pelo mapeamento. Linhas que não são movimentações viram avisos. */
export function applyCsvMapping(
  table: CsvTable,
  mapping: CsvMapping,
): { rows: StatementRow[]; skipped: SkippedLine[] } {
  const rows: StatementRow[] = [];
  const skipped: SkippedLine[] = [];

  table.rows.forEach((cells, index) => {
    const line = index + 1;
    if (index <= mapping.headerRow) return;
    const description = cleanDescription(cells[mapping.description] ?? "");
    const date = parseStatementDate(cells[mapping.date] ?? "");
    if (!date) {
      skipped.push({ line, reason: "Sem data válida (cabeçalho, rodapé ou linha de texto)." });
      return;
    }
    if (/^saldo\b/.test(normalizeDescription(description))) {
      skipped.push({ line, reason: "Linha de saldo, não é movimentação." });
      return;
    }

    let amount: number | null;
    if (mapping.amountMode === "single") {
      amount = parseStatementAmount(cells[mapping.amount] ?? "");
    } else {
      const creditText = cells[mapping.credit] ?? "";
      const debitText = cells[mapping.debit] ?? "";
      const credit = creditText === "" ? 0 : parseStatementAmount(creditText);
      const debit = debitText === "" ? 0 : parseStatementAmount(debitText);
      amount = credit === null || debit === null ? null : Math.abs(credit) - Math.abs(debit);
    }
    if (amount === null) {
      skipped.push({ line, reason: "Valor inválido." });
      return;
    }
    if (amount === 0) {
      skipped.push({ line, reason: "Valor zero." });
      return;
    }
    rows.push({
      line,
      date,
      amountCents: amount,
      description: description === "" ? "Sem descrição" : description,
      externalId: null,
    });
  });

  return { rows, skipped };
}
