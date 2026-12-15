import { describe, expect, it } from "vitest";
import { formatPercent, goalPlan, monthsUntil } from "@/features/goals/progress";
import { contributionSchema, goalSchema } from "@/features/goals/schemas";

const GOAL = "11111111-1111-4111-8111-111111111111";

describe("meses até a data limite", () => {
  it("conta o mês atual e o último mês só se o dia chega", () => {
    expect(monthsUntil("2026-12-15", "2026-12-31")).toBe(1);
    expect(monthsUntil("2026-12-15", "2027-01-10")).toBe(1);
    expect(monthsUntil("2026-12-15", "2027-01-15")).toBe(2);
    expect(monthsUntil("2026-12-15", "2027-12-15")).toBe(13);
    expect(monthsUntil("2026-12-15", "2026-12-15")).toBe(1);
  });
});

describe("plano da meta", () => {
  const base = { targetCents: 300000, today: "2026-12-15" };

  it("no prazo: quanto falta e quanto guardar por mês (arredondado para cima)", () => {
    expect(goalPlan({ ...base, savedCents: 100000, deadline: "2027-02-15" })).toEqual({
      situation: "on_track",
      remainingCents: 200000,
      monthsLeft: 3,
      monthlyCents: 66667,
      barPercent: (100000 / 300000) * 100,
    });
  });

  it("atingida, sem cortar o percentual do banco, e barra até 100", () => {
    const plan = goalPlan({ ...base, savedCents: 330000, deadline: null });
    expect(plan.situation).toBe("reached");
    expect(plan.remainingCents).toBe(0);
    expect(plan.barPercent).toBe(100);
  });

  it("prazo encerrado e sem data limite", () => {
    expect(goalPlan({ ...base, savedCents: 0, deadline: "2026-12-14" }).situation).toBe("overdue");
    expect(goalPlan({ ...base, savedCents: 0, deadline: null })).toMatchObject({
      situation: "no_deadline",
      monthlyCents: null,
      barPercent: 0,
    });
  });

  it("percentual no formato brasileiro", () => {
    expect(formatPercent(41.7)).toBe("41,7%");
    expect(formatPercent(110)).toBe("110%");
    expect(formatPercent(0)).toBe("0%");
  });
});

describe("formulários de meta", () => {
  it("meta: valor obrigatório e data limite opcional em DD/MM/AAAA", () => {
    expect(
      goalSchema.safeParse({ id: "", name: "Viagem", amount: "3.000,00", deadline: "" }).data,
    ).toEqual({ id: null, name: "Viagem", amount: 300000, deadline: null });
    expect(
      goalSchema.safeParse({ id: "", name: "Viagem", amount: "3.000,00", deadline: "31/12/2030" })
        .data?.deadline,
    ).toBe("2030-12-31");
    expect(
      goalSchema.safeParse({ id: "", name: "Viagem", amount: "0", deadline: "" }).success,
    ).toBe(false);
    expect(goalSchema.safeParse({ id: "", name: "", amount: "10,00", deadline: "" }).success).toBe(
      false,
    );
    expect(
      goalSchema.safeParse({ id: "", name: "V", amount: "10,00", deadline: "31/02/2030" }).success,
    ).toBe(false);
  });

  it("aporte e retirada: tipo conhecido, valor positivo e data", () => {
    const base = { id: "", goalId: GOAL, amount: "50,00", occurredOn: "15/12/2026", notes: "" };
    expect(contributionSchema.safeParse({ ...base, kind: "deposit" }).data).toMatchObject({
      kind: "deposit",
      amount: 5000,
      occurredOn: "2026-12-15",
      notes: null,
    });
    expect(contributionSchema.safeParse({ ...base, kind: "bonus" }).success).toBe(false);
    expect(
      contributionSchema.safeParse({ ...base, kind: "withdrawal", amount: "-5" }).success,
    ).toBe(false);
  });
});
