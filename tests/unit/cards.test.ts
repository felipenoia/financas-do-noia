import { describe, expect, it } from "vitest";
import {
  chargesAreNegative,
  classifyCardRows,
  findKnownPurchase,
  isInvoicePaymentLine,
  parseInstallment,
  similarDescriptions,
  type KnownPurchase,
} from "@/features/import/card-matching";
import type { StatementRow } from "@/features/import/normalize";
import { confirmCardImportSchema } from "@/features/import/schemas";
import { installmentLabel, virtualInvoice, type InvoiceSummary } from "@/features/cards/invoices";
import {
  cardEntrySchema,
  cardSchema,
  invoiceDatesSchema,
  invoicePaymentSchema,
  purchaseSchema,
} from "@/features/cards/schemas";

const CARD = "11111111-1111-4111-8111-111111111111";
const CATEGORY = "22222222-2222-4222-8222-222222222222";
const ACCOUNT = "33333333-3333-4333-8333-333333333333";

describe("cadastro do cartão", () => {
  it("aceita limite em reais e dias de 1 a 31", () => {
    const parsed = cardSchema.safeParse({
      id: "",
      name: " Roxinho ",
      brand: "",
      limit: "5.000,00",
      closingDay: "31",
      dueDay: "5",
      paymentAccountId: "",
    });
    expect(parsed.success && parsed.data).toEqual({
      id: null,
      name: "Roxinho",
      brand: null,
      limit: 500000,
      closingDay: 31,
      dueDay: 5,
      paymentAccountId: null,
    });
  });

  it("recusa dia 0 ou 32 e limite inválido", () => {
    const base = { id: "", name: "C", brand: "", paymentAccountId: "" };
    expect(
      cardSchema.safeParse({ ...base, limit: "1,00", closingDay: "0", dueDay: "5" }).success,
    ).toBe(false);
    expect(
      cardSchema.safeParse({ ...base, limit: "1,00", closingDay: "10", dueDay: "32" }).success,
    ).toBe(false);
    expect(
      cardSchema.safeParse({ ...base, limit: "abc", closingDay: "10", dueDay: "20" }).success,
    ).toBe(false);
  });
});

describe("compra no cartão", () => {
  const base = {
    id: "",
    cardId: CARD,
    description: "",
    categoryId: CATEGORY,
    purchaseDate: "15/12/2026",
    notes: "",
  };

  it("converte valor, parcelas e data", () => {
    const parsed = purchaseSchema.safeParse({ ...base, amount: "100,00", installments: "3" });
    expect(parsed.success && parsed.data).toMatchObject({
      amount: 10000,
      installments: 3,
      purchaseDate: "2026-12-15",
    });
  });

  it("recusa mais de 48 parcelas e parcela menor que R$ 0,01", () => {
    expect(
      purchaseSchema.safeParse({ ...base, amount: "100,00", installments: "49" }).success,
    ).toBe(false);
    expect(purchaseSchema.safeParse({ ...base, amount: "0,02", installments: "3" }).success).toBe(
      false,
    );
  });

  it("estorno, pagamento e datas da fatura validados no servidor", () => {
    expect(
      cardEntrySchema.safeParse({
        id: "",
        cardId: CARD,
        kind: "refund",
        amount: "20,00",
        description: "",
        categoryId: CATEGORY,
        postedOn: "10/12/2026",
        notes: "",
      }).success,
    ).toBe(true);
    expect(
      cardEntrySchema.safeParse({
        id: "",
        cardId: CARD,
        kind: "cashback",
        amount: "20,00",
        description: "",
        categoryId: CATEGORY,
        postedOn: "10/12/2026",
        notes: "",
      }).success,
    ).toBe(false);
    expect(
      invoicePaymentSchema.safeParse({
        invoiceId: CARD,
        accountId: ACCOUNT,
        amount: "0,00",
        paidOn: "10/12/2026",
      }).success,
    ).toBe(false);
    expect(
      invoiceDatesSchema.safeParse({
        invoiceId: CARD,
        closingDate: "20/12/2026",
        dueDate: "10/12/2026",
      }).success,
    ).toBe(false);
  });
});

describe("fatura ainda não gravada", () => {
  const stored: InvoiceSummary[] = [
    {
      id: "a",
      referenceMonth: "2026-10",
      closingDate: "2026-10-10",
      dueDate: "2026-10-20",
      chargesCents: 30000,
      paymentsCents: 10000,
      previousBalanceCents: 0,
      totalDueCents: 30000,
      openCents: 0,
      status: "carried",
    },
    {
      id: "b",
      referenceMonth: "2027-01",
      closingDate: "2027-01-10",
      dueDate: "2027-01-20",
      chargesCents: 5000,
      paymentsCents: 5000,
      previousBalanceCents: 0,
      totalDueCents: 0,
      openCents: 0,
      status: "open",
    },
  ];

  it("leva o saldo das anteriores e considera todos os pagamentos (F1)", () => {
    const invoice = virtualInvoice(
      stored,
      "2026-11",
      { closingDate: "2026-11-10", dueDate: "2026-11-20" },
      "2026-12-15",
    );
    expect(invoice).toMatchObject({
      id: null,
      chargesCents: 0,
      previousBalanceCents: 20000,
      totalDueCents: 20000,
      openCents: 15000,
      status: "closed",
    });
  });

  it("aberta quando o fechamento é depois de hoje", () => {
    const invoice = virtualInvoice(
      [],
      "2027-02",
      { closingDate: "2027-02-10", dueDate: "2027-02-20" },
      "2026-12-15",
    );
    expect(invoice.status).toBe("open");
    expect(invoice.openCents).toBe(0);
  });

  it("rótulo de parcela só para compra parcelada", () => {
    expect(installmentLabel(2, 10)).toBe("2/10");
    expect(installmentLabel(1, 1)).toBe("");
    expect(installmentLabel(null, null)).toBe("");
  });
});

describe("extrato de cartão (R3)", () => {
  const row = (line: number, date: string, cents: number, description: string, id?: string) =>
    ({
      line,
      date,
      amountCents: cents,
      description,
      externalId: id ?? null,
    }) satisfies StatementRow;

  it("lê a parcela em formatos comuns", () => {
    expect(parseInstallment("LOJA X 03/10")).toEqual({ number: 3, count: 10, base: "LOJA X" });
    expect(parseInstallment("LOJA X PARC 3/10")).toEqual({ number: 3, count: 10, base: "LOJA X" });
    expect(parseInstallment("LOJA X - Parcela 3 de 10")).toEqual({
      number: 3,
      count: 10,
      base: "LOJA X",
    });
    expect(parseInstallment("MERCADO")).toBeNull();
    expect(parseInstallment("LOJA 12/03")).toBeNull();
    expect(parseInstallment("LOJA 1/1")).toBeNull();
  });

  it("reconhece pagamento da fatura e o sinal das compras", () => {
    expect(isInvoicePaymentLine("PAGAMENTO RECEBIDO")).toBe(true);
    expect(isInvoicePaymentLine("Pagto fatura")).toBe(true);
    expect(isInvoicePaymentLine("ESTORNO LOJA")).toBe(false);
    expect(
      chargesAreNegative([row(1, "2026-10-01", -100, "A"), row(2, "2026-10-02", 500, "PAGAMENTO")]),
    ).toBe(true);
    expect(
      chargesAreNegative([row(1, "2026-10-01", 100, "A"), row(2, "2026-10-02", 200, "B")]),
    ).toBe(false);
  });

  it("acha a compra conhecida pela quantidade, valor (1 centavo) e descrição", () => {
    const purchases: KnownPurchase[] = [
      {
        id: "p1",
        description: "Loja X",
        installmentCount: 10,
        installments: [{ number: 3, amountCents: 5001 }],
      },
    ];
    const info = { number: 4, count: 10, base: "LOJA X" };
    expect(findKnownPurchase(info, 5000, purchases)?.id).toBe("p1");
    expect(findKnownPurchase(info, 5003, purchases)).toBeNull();
    expect(findKnownPurchase({ ...info, count: 12 }, 5000, purchases)).toBeNull();
    expect(similarDescriptions("LOJA X CENTRO", "Loja X")).toBe(true);
    expect(similarDescriptions("PADARIA", "Loja X")).toBe(false);
  });

  it("classifica ligar, completar (P5), estorno, pagamento e duplicatas", () => {
    const purchases: KnownPurchase[] = [
      {
        id: "p1",
        description: "LOJA X",
        installmentCount: 10,
        installments: [3, 4, 5, 6, 7, 8, 9, 10].map((number) => ({ number, amountCents: 5000 })),
      },
    ];
    const result = classifyCardRows(
      [
        row(1, "2026-10-10", -5000, "LOJA X 04/10"),
        row(2, "2026-10-10", -5000, "LOJA X 02/10"),
        row(3, "2026-10-11", 2000, "ESTORNO LOJA"),
        row(4, "2026-10-12", 9000, "PAGAMENTO RECEBIDO"),
        row(5, "2026-10-13", -1200, "PADARIA", "F5"),
        row(6, "2026-10-14", -3000, "MERCADO"),
        row(7, "2026-10-15", -7000, "OUTRA LOJA 01/05"),
      ],
      {
        externalIds: new Set(["F5"]),
        purchases,
        lines: [{ date: "2026-10-15", amountCents: 3000, description: "Mercado manual" }],
      },
    );
    expect(result.map((item) => item.action.kind)).toEqual([
      "link",
      "complete",
      "refund",
      "payment",
      "purchase",
      "purchase",
      "purchase",
    ]);
    expect(result[0]?.chargeCents).toBe(5000);
    expect(result[2]?.chargeCents).toBe(-2000);
    expect(result[4]?.duplicate).toEqual({ level: "certain" });
    expect(result[5]?.duplicate).toEqual({
      level: "possible",
      match: { date: "2026-10-15", description: "Mercado manual" },
    });
    expect(result[6]?.installment).toEqual({ number: 1, count: 5, base: "OUTRA LOJA" });
  });

  it("confirmação valida parcela e exige categoria fora das compras conhecidas", () => {
    const base = {
      cardId: CARD,
      invoiceMonth: "2026-11",
      fileName: "fatura.ofx",
      fileType: "ofx",
      fileSha256: "a".repeat(64),
      rowsTotal: 1,
      mapping: null,
    };
    const rowBase = {
      action: "purchase",
      amountCents: 5000,
      date: "2026-10-15",
      description: "LOJA",
      categoryId: CATEGORY,
      externalId: null,
      installmentNumber: 3,
      installmentCount: 10,
      purchaseId: null,
    };
    expect(confirmCardImportSchema.safeParse({ ...base, rows: [rowBase] }).success).toBe(true);
    expect(
      confirmCardImportSchema.safeParse({
        ...base,
        rows: [{ ...rowBase, installmentNumber: 11 }],
      }).success,
    ).toBe(false);
    expect(
      confirmCardImportSchema.safeParse({ ...base, rows: [{ ...rowBase, categoryId: null }] })
        .success,
    ).toBe(false);
    expect(
      confirmCardImportSchema.safeParse({
        ...base,
        rows: [{ ...rowBase, categoryId: null, purchaseId: CARD }],
      }).success,
    ).toBe(true);
    expect(
      confirmCardImportSchema.safeParse({
        ...base,
        rows: [{ ...rowBase, action: "refund" }],
      }).success,
    ).toBe(false);
    expect(
      confirmCardImportSchema.safeParse({
        ...base,
        rows: [{ ...rowBase, amountCents: -5000 }],
      }).success,
    ).toBe(false);
  });
});
