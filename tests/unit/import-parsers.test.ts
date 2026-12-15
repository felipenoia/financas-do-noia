import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findDuplicates, suggestCategories } from "@/features/import/dedupe";
import {
  cleanDescription,
  decodeStatement,
  normalizeDescription,
  parseStatementAmount,
  parseStatementDate,
} from "@/features/import/normalize";
import { applyCsvMapping, readCsvTable, suggestCsvMapping } from "@/features/import/parsers/csv";
import { looksLikeOfx, parseOfx } from "@/features/import/parsers/ofx";

// Arquivos de TESTE com dados fictícios, no formato dos bancos brasileiros.
const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(__dirname, "../fixtures/import", name)));

describe("valores de extrato", () => {
  it.each([
    ["1.250,00", 125000],
    ["-1.250,00", -125000],
    ["1250.00", 125000],
    ["-35.90", -3590],
    ["1,250.00", 125000],
    ["R$ -12,30", -1230],
    ["12,30-", -1230],
    ["(12,30)", -1230],
    ["12,30 D", -1230],
    ["12,30 C", 1230],
    ["+7,5", 750],
    ["1.250", 125000],
    ["0,01", 1],
  ])("%s → %i centavos", (text, cents) => {
    expect(parseStatementAmount(text)).toBe(cents);
  });

  it.each(["", "abc", "1,2,3", "12,345,67", "--5"])("recusa %j", (text) => {
    expect(parseStatementAmount(text)).toBeNull();
  });
});

describe("datas de extrato", () => {
  it.each([
    ["31/12/2026", "2026-12-31"],
    ["31/12/26", "2026-12-31"],
    ["2026-12-31", "2026-12-31"],
    ["20261231120000[-3:BRT]", "2026-12-31"],
    ["31.12.2026", "2026-12-31"],
  ])("%s → %s", (text, iso) => {
    expect(parseStatementDate(text)).toBe(iso);
  });

  it("recusa data inexistente ou texto", () => {
    expect(parseStatementDate("31/02/2026")).toBeNull();
    expect(parseStatementDate("Saldo")).toBeNull();
  });
});

describe("texto do arquivo", () => {
  it("lê Windows-1252 quando não é UTF-8", () => {
    expect(decodeStatement(new Uint8Array([0x50, 0xc3, 0x4f]))).toBe("PÃO");
  });
  it("remove BOM do UTF-8", () => {
    expect(decodeStatement(new TextEncoder().encode("﻿Data"))).toBe("Data");
  });
  it("limpa e normaliza descrições", () => {
    expect(cleanDescription("  PIX\tRECEBIDO \n  JOÃO ")).toBe("PIX RECEBIDO JOÃO");
    expect(normalizeDescription("Pão-de-Açúcar  Nº 12")).toBe("pao de acucar n 12");
  });
});

describe("OFX", () => {
  it("lê OFX 1.x (SGML) em Windows-1252 com valores em ponto e vírgula", () => {
    const text = decodeStatement(fixture("extrato-teste.ofx"));
    expect(looksLikeOfx(text)).toBe(true);
    const { rows, skipped } = parseOfx(text);
    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      {
        line: 1,
        date: "2026-12-05",
        amountCents: 450000,
        description: "SALARIO EMPRESA TESTE",
        externalId: "TESTE-0001",
      },
      {
        line: 2,
        date: "2026-12-06",
        amountCents: -3590,
        description: "PADARIA PÃO QUENTE",
        externalId: "TESTE-0002",
      },
      {
        line: 3,
        date: "2026-12-08",
        amountCents: -125000,
        description: "ALUGUEL & CONDOMINIO",
        externalId: "TESTE-0003",
      },
    ]);
  });

  it("lê OFX 2.x (XML) e usa NAME quando não há MEMO", () => {
    const xml = `<?xml version="1.0"?><?OFX OFXHEADER="200" VERSION="211"?>
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261210</DTPOSTED><TRNAMT>-10.00</TRNAMT><FITID>X1</FITID><NAME>LOJA TESTE</NAME></STMTTRN>
<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>2026</DTPOSTED><TRNAMT>-1.00</TRNAMT><FITID>X2</FITID></STMTTRN>
<STMTTRN><DTPOSTED>20261211</DTPOSTED><TRNAMT>0.00</TRNAMT></STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const { rows, skipped } = parseOfx(xml);
    expect(rows).toEqual([
      {
        line: 1,
        date: "2026-12-10",
        amountCents: -1000,
        description: "LOJA TESTE",
        externalId: "X1",
      },
    ]);
    expect(skipped.map((item) => item.line)).toEqual([2, 3]);
  });
});

describe("CSV", () => {
  it("sugere colunas pelo cabeçalho e ignora saldos e títulos", () => {
    const table = readCsvTable(decodeStatement(fixture("extrato-teste.csv")));
    const mapping = suggestCsvMapping(table);
    expect(mapping).toEqual({
      headerRow: 1,
      date: 0,
      description: 1,
      amountMode: "single",
      amount: 2,
    });
    const { rows, skipped } = applyCsvMapping(table, mapping);
    expect(rows.map((row) => [row.date, row.amountCents, row.description])).toEqual([
      ["2026-12-03", 120050, "PIX RECEBIDO CLIENTE TESTE"],
      ["2026-12-04", -23015, "MERCADO TESTE"],
      ["2026-12-04", -4500, "Farmácia; unidade 2"],
    ]);
    expect(skipped.map((item) => item.line)).toEqual([3, 7]);
  });

  it("aceita crédito e débito em colunas separadas", () => {
    const table = readCsvTable(
      "Data,Descrição,Crédito,Débito\n2026-12-01,Depósito,100.00,\n2026-12-02,Conta de luz,,80.10\n",
    );
    const mapping = suggestCsvMapping(table);
    expect(mapping).toMatchObject({
      amountMode: "split",
      credit: 2,
      debit: 3,
      date: 0,
      description: 1,
    });
    const { rows } = applyCsvMapping(table, mapping);
    expect(rows.map((row) => row.amountCents)).toEqual([10000, -8010]);
  });

  it("sem cabeçalho, deduz as colunas pelo conteúdo", () => {
    const table = readCsvTable("05/12/2026,Uber viagem,-23.40\n06/12/2026,Reembolso,15.00\n");
    expect(suggestCsvMapping(table)).toEqual({
      headerRow: -1,
      date: 0,
      description: 1,
      amountMode: "single",
      amount: 2,
    });
  });
});

describe("duplicidade e categorias", () => {
  const rows = [
    { line: 1, date: "2026-12-05", amountCents: -3590, description: "PADARIA", externalId: "F1" },
    {
      line: 2,
      date: "2026-12-06",
      amountCents: -1000,
      description: "Café da Esquina",
      externalId: null,
    },
    { line: 3, date: "2026-12-08", amountCents: -5000, description: "Mercado", externalId: null },
    { line: 4, date: "2026-12-09", amountCents: 2000, description: "Novo", externalId: null },
  ];

  it("classifica certa, provável e possível", () => {
    const result = findDuplicates(rows, [
      { id: "a", date: "2026-11-01", signedCents: -9, description: "x", externalId: "F1" },
      {
        id: "b",
        date: "2026-12-06",
        signedCents: -1000,
        description: "CAFE DA ESQUINA",
        externalId: null,
      },
      {
        id: "c",
        date: "2026-12-10",
        signedCents: -5000,
        description: "Compra à mão",
        externalId: null,
      },
      { id: "d", date: "2026-12-09", signedCents: -2000, description: "Novo", externalId: null },
    ]);
    expect(result[0]).toEqual({ level: "certain" });
    expect(result[1]).toMatchObject({ level: "probable" });
    expect(result[2]).toMatchObject({ level: "possible", match: { description: "Compra à mão" } });
    expect(result[3]).toBeNull(); // mesmo valor, mas no sentido oposto
  });

  it("sugere a categoria já usada em descrição igual ou parecida, do mesmo tipo", () => {
    const suggestions = suggestCategories(rows, [
      { description: "padaria", categoryId: "food", kind: "expense" },
      { description: "Café da esquina centro", categoryId: "fun", kind: "expense" },
      { description: "Novo", categoryId: "wrong-kind", kind: "expense" },
    ]);
    expect(suggestions).toEqual(["food", "fun", null, null]);
  });
});
