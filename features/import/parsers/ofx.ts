import {
  cleanDescription,
  parseStatementAmount,
  parseStatementDate,
  type SkippedLine,
  type StatementRow,
} from "../normalize";

// Leitor de OFX próprio e pequeno (planejamento, seção 7): OFX 1.x (SGML, com
// tags sem fechamento, usado pela maioria dos bancos brasileiros) e OFX 2.x
// (XML). Lê de cada STMTTRN: DTPOSTED, TRNAMT, FITID, MEMO e NAME.

export type OfxResult = { rows: StatementRow[]; skipped: SkippedLine[] };

/** Indica se o texto parece um OFX (cabeçalho SGML ou XML com a tag OFX). */
export function looksLikeOfx(text: string): boolean {
  return /OFXHEADER\s*[:=]/i.test(text.slice(0, 2000)) || /<OFX>/i.test(text.slice(0, 5000));
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&nbsp;": " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp);/gi,
    (entity) => ENTITIES[entity.toLowerCase()] ?? entity,
  );
}

/** Valor de uma tag dentro do bloco: vale para "<TAG>valor" e "<TAG>valor</TAG>". */
function tagValue(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block);
  if (!match) return null;
  const value = decodeEntities(match[1] ?? "").trim();
  return value === "" ? null : value;
}

export function parseOfx(text: string): OfxResult {
  const rows: StatementRow[] = [];
  const skipped: SkippedLine[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);

  blocks.forEach((raw, index) => {
    const line = index + 1;
    // O bloco termina no fechamento da transação ou da lista.
    const block = raw.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0] ?? raw;
    const date = parseStatementDate(tagValue(block, "DTPOSTED") ?? "");
    const amount = parseStatementAmount(tagValue(block, "TRNAMT") ?? "");
    const memo = tagValue(block, "MEMO");
    const name = tagValue(block, "NAME");
    const description = cleanDescription(memo ?? name ?? "");

    if (!date) {
      skipped.push({ line, reason: "Data inválida ou ausente." });
      return;
    }
    if (amount === null) {
      skipped.push({ line, reason: "Valor inválido ou ausente." });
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
      externalId: tagValue(block, "FITID")?.slice(0, 255) ?? null,
    });
  });

  return { rows, skipped };
}
