import { describe, expect, it } from "vitest";
import { centsToDecimal, number, protectFormula, text, toCsv } from "@/features/account/csv";
import { requestAccountDeletion } from "@/features/account/delete-request";
import { deleteAccountSchema } from "@/features/account/schemas";
import { isPrivatePath } from "@/lib/auth/routes";

describe("CSV das movimentações", () => {
  it("protege textos que a planilha executaria como fórmula", () => {
    expect(protectFormula("=SOMA(A1)")).toBe("'=SOMA(A1)");
    expect(protectFormula("+55 11")).toBe("'+55 11");
    expect(protectFormula("-desconto")).toBe("'-desconto");
    expect(protectFormula("@usuario")).toBe("'@usuario");
    expect(protectFormula("Mercado")).toBe("Mercado");
  });

  it("usa ; e BOM, põe aspas quando preciso e não mexe nos números do app", () => {
    const csv = toCsv(["Descrição", "Valor (R$)"], [[text('Pão; "francês"'), number("-12,50")]]);
    expect(csv).toBe('﻿Descrição;Valor (R$)\r\n"Pão; ""francês""";-12,50\r\n');
  });

  it("formata centavos no padrão brasileiro, sem ponto flutuante", () => {
    expect(centsToDecimal(125000)).toBe("1.250,00");
    expect(centsToDecimal(-123456)).toBe("-1.234,56");
    expect(centsToDecimal(5)).toBe("0,05");
    expect(centsToDecimal(99_999_999_999)).toBe("999.999.999,99");
  });
});

describe("confirmação da exclusão", () => {
  it("exige a senha e EXCLUIR em maiúsculas", () => {
    expect(
      deleteAccountSchema.safeParse({ accountPassword: "x", confirmation: " EXCLUIR " }).success,
    ).toBe(true);
    expect(
      deleteAccountSchema.safeParse({ accountPassword: "x", confirmation: "excluir" }).success,
    ).toBe(false);
    expect(
      deleteAccountSchema.safeParse({ accountPassword: "", confirmation: "EXCLUIR" }).success,
    ).toBe(false);
  });

  it("a página de confirmação abre sem login", () => {
    expect(isPrivatePath("/conta-excluida")).toBe(false);
    expect(isPrivatePath("/configuracoes/exportar/json")).toBe(true);
  });
});

describe("chamada à função de exclusão", () => {
  const base = {
    functionUrl: "https://exemplo.test/functions/v1/delete-account",
    publishableKey: "chave-publica",
    accessToken: "token",
    password: "senha",
    timeoutMs: 1000,
  };
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("envia o token no cabeçalho e só a senha no corpo", async () => {
    const calls: RequestInit[] = [];
    const result = await requestAccountDeletion({
      ...base,
      fetchImpl: async (_url, init) => {
        calls.push(init ?? {});
        return reply(200, { status: "deleted" });
      },
    });
    expect(result).toBe("deleted");
    expect(calls).toHaveLength(1);
    expect((calls[0]?.headers as Record<string, string>).Authorization).toBe("Bearer token");
    expect(JSON.parse(String(calls[0]?.body))).toEqual({ password: "senha" });
  });

  it("tenta de novo até 2 vezes quando a resposta se perde", async () => {
    let attempts = 0;
    const result = await requestAccountDeletion({
      ...base,
      fetchImpl: async () => {
        attempts++;
        if (attempts === 1) throw new TypeError("rede");
        if (attempts === 2) return reply(502, {});
        return reply(200, { status: "deleted" });
      },
    });
    expect(result).toBe("deleted");
    expect(attempts).toBe(3);
  });

  it("desiste depois de 3 tentativas sem resposta", async () => {
    let attempts = 0;
    const result = await requestAccountDeletion({
      ...base,
      fetchImpl: async () => {
        attempts++;
        throw new TypeError("rede");
      },
    });
    expect(result).toBe("unavailable");
    expect(attempts).toBe(3);
  });

  it("não repete quando a senha está errada ou o token foi recusado", async () => {
    let attempts = 0;
    const wrong = await requestAccountDeletion({
      ...base,
      fetchImpl: async () => {
        attempts++;
        return reply(403, { status: "wrong_password" });
      },
    });
    expect(wrong).toBe("wrong_password");
    expect(attempts).toBe(1);
    const gateway = await requestAccountDeletion({
      ...base,
      fetchImpl: async () => reply(401, { code: "UNAUTHORIZED_INVALID_JWT_FORMAT" }),
    });
    expect(gateway).toBe("unauthorized");
  });
});
