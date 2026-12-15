import { describe, expect, it } from "vitest";
import { accountSchema } from "@/features/accounts/schemas";
import { filtersToParams, parseTransactionFilters } from "@/features/transactions/filters";
import { transactionSchema, transferSchema } from "@/features/transactions/schemas";

const uuidA = "11111111-1111-4111-8111-111111111111";
const uuidB = "22222222-2222-4222-8222-222222222222";

const base = {
  id: "",
  type: "expense",
  amount: "35,90",
  description: "  Mercado  ",
  categoryId: uuidA,
  accountId: uuidB,
  occurredOn: "2026-12-10",
  status: "paid",
  dueOn: "",
  paidOn: "",
  notes: "",
};

describe("transactionSchema", () => {
  it("converte valor, limpa texto e usa a data da movimentação como pagamento (P3)", () => {
    const parsed = transactionSchema.parse(base);
    expect(parsed).toMatchObject({
      id: null,
      amount: 3590,
      description: "Mercado",
      paidOn: "2026-12-10",
      dueOn: null,
      notes: null,
    });
  });

  it("aceita datas em DD/MM/AAAA e grava em AAAA-MM-DD (D-44)", () => {
    const parsed = transactionSchema.parse({
      ...base,
      occurredOn: "10/12/2026",
      dueOn: "15/12/2026",
      paidOn: "11/12/2026",
    });
    expect(parsed).toMatchObject({
      occurredOn: "2026-12-10",
      dueOn: "2026-12-15",
      paidOn: "2026-12-11",
    });
  });

  it("pendente nunca tem data de pagamento", () => {
    const parsed = transactionSchema.parse({ ...base, status: "pending", paidOn: "2026-12-11" });
    expect(parsed.paidOn).toBeNull();
  });

  it("respeita a data de pagamento informada", () => {
    expect(transactionSchema.parse({ ...base, paidOn: "2026-12-12" }).paidOn).toBe("2026-12-12");
  });

  it.each([
    ["amount", "0"],
    ["amount", "abc"],
    ["occurredOn", "2026-02-30"],
    ["categoryId", "nao-e-uuid"],
    ["type", "transfer"],
    ["status", "talvez"],
    ["dueOn", "31-12-2026"],
  ])("recusa %s = %j", (field, value) => {
    const result = transactionSchema.safeParse({ ...base, [field]: value });
    expect(result.success).toBe(false);
  });

  it("recusa descrição longa demais", () => {
    expect(transactionSchema.safeParse({ ...base, description: "x".repeat(201) }).success).toBe(
      false,
    );
  });
});

describe("accountSchema", () => {
  const account = {
    id: "",
    name: "Principal",
    bankName: "",
    type: "checking",
    initialBalance: "-150,25",
    initialBalanceDate: "01/12/2026",
  };
  it("aceita saldo inicial negativo", () => {
    expect(accountSchema.parse(account)).toMatchObject({
      initialBalance: -15025,
      bankName: null,
      initialBalanceDate: "2026-12-01",
    });
  });
  it("recusa tipo desconhecido", () => {
    expect(accountSchema.safeParse({ ...account, type: "cripto" }).success).toBe(false);
  });
  it("id vazio cria; id válido edita; id inválido é recusado", () => {
    expect(accountSchema.parse(account).id).toBeNull();
    const id = "0b6f1a52-4c1e-4d7a-9a51-2f3c8e9d1a10";
    expect(accountSchema.parse({ ...account, id }).id).toBe(id);
    expect(accountSchema.safeParse({ ...account, id: "1; drop" }).success).toBe(false);
  });
});

describe("transferSchema", () => {
  const transfer = {
    id: "",
    amount: "500,00",
    description: "",
    accountId: uuidA,
    destinationAccountId: uuidB,
    occurredOn: "12/12/2026",
    notes: "",
  };

  it("aceita transferência e usa a descrição padrão", () => {
    expect(transferSchema.parse(transfer)).toEqual({
      id: null,
      amount: 50000,
      description: "Transferência",
      accountId: uuidA,
      destinationAccountId: uuidB,
      occurredOn: "2026-12-12",
      notes: null,
    });
  });

  it("recusa origem igual ao destino, no campo de destino", () => {
    const result = transferSchema.safeParse({ ...transfer, destinationAccountId: uuidA });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["destinationAccountId"]);
  });

  it("recusa valor zero, conta inválida e data impossível", () => {
    expect(transferSchema.safeParse({ ...transfer, amount: "0" }).success).toBe(false);
    expect(transferSchema.safeParse({ ...transfer, accountId: "x" }).success).toBe(false);
    expect(transferSchema.safeParse({ ...transfer, occurredOn: "31/02/2026" }).success).toBe(false);
  });
});

describe("filtros da lista", () => {
  it("aceita o filtro de transferências", () => {
    const filters = parseTransactionFilters({ tipo: "transferencia" }, "2026-12");
    expect(filters.type).toBe("transfer");
    expect(filtersToParams(filters)).toEqual({ tipo: "transferencia" });
  });

  it("lê os filtros em português e ignora valores inválidos", () => {
    const filters = parseTransactionFilters(
      {
        mes: "2026-11",
        tipo: "despesa",
        situacao: "x",
        categoria: uuidA,
        conta: "1",
        busca: "  luz ",
      },
      "2026-12",
    );
    expect(filters).toEqual({
      month: "2026-11",
      type: "expense",
      status: null,
      categoryId: uuidA,
      accountId: null,
      search: "luz",
    });
    expect(filtersToParams(filters)).toEqual({ tipo: "despesa", categoria: uuidA, busca: "luz" });
  });

  it("sem parâmetros usa o mês atual", () => {
    expect(parseTransactionFilters({}, "2026-12").month).toBe("2026-12");
  });

  it("não aceita chaves herdadas como valor de filtro", () => {
    expect(parseTransactionFilters({ tipo: "toString" }, "2026-12").type).toBeNull();
  });
});
