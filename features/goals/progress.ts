// Progresso das metas (Fase 11): contas da tela a partir do saldo calculado
// no banco (goal_progress). Funções puras, cobertas por testes unitários.

export type GoalSituation =
  /** Saldo chegou ao valor desejado (pode passar de 100%). */
  | "reached"
  /** Data limite já passou e o valor não foi atingido. */
  | "overdue"
  /** Ainda dá tempo: há data limite no futuro (ou hoje). */
  | "on_track"
  /** Sem data limite. */
  | "no_deadline";

export type GoalPlan = {
  situation: GoalSituation;
  /** Quanto falta (zero quando atingida). */
  remainingCents: number;
  /** Meses que restam até a data limite, contando o mês atual. */
  monthsLeft: number | null;
  /** Quanto guardar por mês para chegar na data (arredondado para cima). */
  monthlyCents: number | null;
  /** Percentual para a barra, de 0 a 100. */
  barPercent: number;
};

function parts(iso: string): [number, number, number] {
  const [year, month, day] = iso.split("-").map(Number);
  return [year ?? 0, month ?? 1, day ?? 1];
}

/**
 * Meses com aporte possível até a data limite, contando o mês atual: de
 * 15/12 a 31/12 é 1; a 10/01 também é 1 (o dia 15 de janeiro não chega); a
 * 15/01 são 2. Nunca menos que 1 se a data ainda não passou.
 */
export function monthsUntil(today: string, deadline: string): number {
  const [y1, m1, d1] = parts(today);
  const [y2, m2, d2] = parts(deadline);
  const months = (y2 - y1) * 12 + (m2 - m1) + (d2 >= d1 ? 1 : 0);
  return Math.max(1, months);
}

export function goalPlan(input: {
  savedCents: number;
  targetCents: number;
  deadline: string | null;
  today: string;
}): GoalPlan {
  const remainingCents = Math.max(0, input.targetCents - input.savedCents);
  const barPercent =
    input.targetCents > 0
      ? Math.min(100, Math.max(0, (input.savedCents / input.targetCents) * 100))
      : 0;
  if (remainingCents === 0) {
    return {
      situation: "reached",
      remainingCents,
      monthsLeft: null,
      monthlyCents: null,
      barPercent,
    };
  }
  if (!input.deadline) {
    return {
      situation: "no_deadline",
      remainingCents,
      monthsLeft: null,
      monthlyCents: null,
      barPercent,
    };
  }
  if (input.deadline < input.today) {
    return { situation: "overdue", remainingCents, monthsLeft: 0, monthlyCents: null, barPercent };
  }
  const monthsLeft = monthsUntil(input.today, input.deadline);
  return {
    situation: "on_track",
    remainingCents,
    monthsLeft,
    monthlyCents: Math.ceil(remainingCents / monthsLeft),
    barPercent,
  };
}

/** "41,7%" (sem cortar acima de 100%). */
export function formatPercent(value: number): string {
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 })}%`;
}
