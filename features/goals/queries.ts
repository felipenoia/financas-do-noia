import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ContributionKind } from "./schemas";

const LOAD_ERROR = "Não foi possível carregar as metas.";

export type GoalRow = {
  id: string;
  name: string;
  targetCents: number;
  deadline: string | null;
  archivedReason: "completed" | "cancelled" | null;
  savedCents: number;
  depositsCents: number;
  withdrawalsCents: number;
  progressPercent: number;
  movements: number;
  lastMovementOn: string | null;
};

const COLUMNS =
  "goal_id, name, target_cents, deadline, archived_at, archived_reason, saved_cents, deposits_cents, withdrawals_cents, progress_percent, movements, last_movement_on, created_at";

type RawGoal = {
  goal_id: string | null;
  name: string | null;
  target_cents: number | null;
  deadline: string | null;
  archived_at: string | null;
  archived_reason: string | null;
  saved_cents: number | null;
  deposits_cents: number | null;
  withdrawals_cents: number | null;
  progress_percent: number | null;
  movements: number | null;
  last_movement_on: string | null;
};

function toGoalRow(row: RawGoal): GoalRow[] {
  if (!row.goal_id || !row.name || !row.target_cents) return [];
  return [
    {
      id: row.goal_id,
      name: row.name,
      targetCents: row.target_cents,
      deadline: row.deadline,
      archivedReason:
        row.archived_at === null
          ? null
          : row.archived_reason === "completed"
            ? "completed"
            : "cancelled",
      savedCents: row.saved_cents ?? 0,
      depositsCents: row.deposits_cents ?? 0,
      withdrawalsCents: row.withdrawals_cents ?? 0,
      progressPercent: Number(row.progress_percent ?? 0),
      movements: row.movements ?? 0,
      lastMovementOn: row.last_movement_on,
    },
  ];
}

/** Todas as metas do usuário, com o progresso calculado no banco. */
export async function listGoals(): Promise<GoalRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("goal_progress")
    .select(COLUMNS)
    .order("deadline", { ascending: true, nullsFirst: false })
    .order("created_at");
  if (error) throw new Error(LOAD_ERROR);
  return data.flatMap(toGoalRow);
}

/** Uma meta, ou null se não existir (ou for de outra pessoa). */
export async function getGoal(id: string): Promise<GoalRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("goal_progress")
    .select(COLUMNS)
    .eq("goal_id", id)
    .maybeSingle();
  if (error) throw new Error(LOAD_ERROR);
  return data ? (toGoalRow(data)[0] ?? null) : null;
}

export type ContributionRow = {
  id: string;
  goalId: string;
  kind: ContributionKind;
  amountCents: number;
  occurredOn: string;
  notes: string | null;
};

/** Aportes e retiradas da meta, do mais recente para o mais antigo. */
export async function listContributions(goalId: string): Promise<ContributionRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("goal_contributions")
    .select("id, goal_id, kind, amount_cents, occurred_on, notes")
    .eq("goal_id", goalId)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(LOAD_ERROR);
  return data.map((row) => ({
    id: row.id,
    goalId: row.goal_id,
    kind: row.kind === "withdrawal" ? "withdrawal" : "deposit",
    amountCents: row.amount_cents,
    occurredOn: row.occurred_on,
    notes: row.notes,
  }));
}
