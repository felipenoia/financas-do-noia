-- Fase 11: metas financeiras (R1, F2).
-- O saldo de cada meta é calculado pela view goal_progress, nunca gravado.
-- Meta arquivada (concluída ou cancelada) não recebe nem muda aportes; o
-- histórico continua visível. Meta com aportes não é excluída (FK sem cascata).

-- ---------------------------------------------------------------------------
-- goal_progress: saldo acumulado, aportes, retiradas e percentual (R1)
-- ---------------------------------------------------------------------------
create view public.goal_progress
with (security_invoker = true) as
select
  g.id as goal_id,
  g.user_id,
  g.name,
  g.target_cents,
  g.deadline,
  g.archived_at,
  g.archived_reason,
  g.created_at,
  coalesce(c.deposits_cents, 0)::bigint as deposits_cents,
  coalesce(c.withdrawals_cents, 0)::bigint as withdrawals_cents,
  (coalesce(c.deposits_cents, 0) - coalesce(c.withdrawals_cents, 0))::bigint as saved_cents,
  -- Percentual com uma casa, sem cortar acima de 100% (a tela mostra "atingida").
  round((coalesce(c.deposits_cents, 0) - coalesce(c.withdrawals_cents, 0)) * 100.0
        / g.target_cents, 1) as progress_percent,
  coalesce(c.movements, 0)::integer as movements,
  c.last_movement_on
from public.financial_goals g
left join lateral (
  select
    sum(gc.amount_cents) filter (where gc.kind = 'deposit') as deposits_cents,
    sum(gc.amount_cents) filter (where gc.kind = 'withdrawal') as withdrawals_cents,
    count(*) as movements,
    max(gc.occurred_on) as last_movement_on
  from public.goal_contributions gc
  where gc.goal_id = g.id
) c on true;

comment on view public.goal_progress is
  'Saldo acumulado (aportes − retiradas) e percentual de cada meta (R1); calculado, nunca gravado.';

revoke all on public.goal_progress from public, anon, authenticated;
grant select on public.goal_progress to authenticated;

-- ---------------------------------------------------------------------------
-- Meta arquivada não registra, altera nem exclui aportes e retiradas (F2).
-- ---------------------------------------------------------------------------
create function public.guard_archived_goal()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- A cascata da exclusão da conta do usuário roda dentro de outro gatilho.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  if exists (
    select 1 from public.financial_goals g
     where g.archived_at is not null
       and g.id in (
         case when tg_op <> 'DELETE' then new.goal_id end,
         case when tg_op <> 'INSERT' then old.goal_id end
       )
  ) then
    raise exception 'Meta arquivada não recebe aportes nem retiradas. Reative a meta antes.'
      using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function public.guard_archived_goal() from public, anon, authenticated;

create trigger guard_archived_goal before insert or update or delete on public.goal_contributions
  for each row execute function public.guard_archived_goal();
