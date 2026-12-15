-- Metas (Fase 11): progresso calculado (R1), meta arquivada sem aportes e
-- exclusão só sem aportes (F2), exclusão da conta do usuário e isolamento.
begin;
select plan(13);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select ok(
  not has_table_privilege('anon', 'public.goal_progress', 'select')
  and has_table_privilege('authenticated', 'public.goal_progress', 'select')
  and not has_table_privilege('authenticated', 'public.goal_progress', 'insert,update,delete')
  and not has_function_privilege('authenticated', 'public.guard_archived_goal()', 'execute'),
  'goal_progress: só leitura e fechada ao anônimo; gatilho sem execução direta'
);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'g@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'h@exemplo.test');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e1');

insert into public.financial_goals (id, name, target_cents, deadline) values
  ('e0000000-0000-0000-0000-000000000001', 'Viagem', 300000, '2027-12-31'),
  ('e0000000-0000-0000-0000-000000000002', 'Criada por engano', 1000, null);
insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on) values
  ('e0000000-0000-0000-0000-000000000001', 'deposit', 100000, '2026-10-01'),
  ('e0000000-0000-0000-0000-000000000001', 'deposit', 50000, '2026-11-01'),
  ('e0000000-0000-0000-0000-000000000001', 'withdrawal', 25000, '2026-11-15');

select results_eq(
  $$ select deposits_cents, withdrawals_cents, saved_cents, progress_percent, movements, last_movement_on
       from public.goal_progress where goal_id = 'e0000000-0000-0000-0000-000000000001' $$,
  $$ values (150000::bigint, 25000::bigint, 125000::bigint, 41.7::numeric, 3, '2026-11-15'::date) $$,
  'progresso: aportes − retiradas, percentual com uma casa'
);
select results_eq(
  $$ select saved_cents, progress_percent, movements
       from public.goal_progress where goal_id = 'e0000000-0000-0000-0000-000000000002' $$,
  $$ values (0::bigint, 0.0::numeric, 0) $$,
  'meta sem aportes: saldo zero'
);

insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on) values
  ('e0000000-0000-0000-0000-000000000001', 'deposit', 300000, '2026-12-01');
select is(
  (select progress_percent from public.goal_progress where goal_id = 'e0000000-0000-0000-0000-000000000001'),
  141.7::numeric, 'acima de 100% o percentual não é cortado'
);

-- F2: excluir só sem aportes.
select throws_ok(
  $$ delete from public.financial_goals where id = 'e0000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'meta com aportes não pode ser excluída'
);
select lives_ok(
  $$ delete from public.financial_goals where id = 'e0000000-0000-0000-0000-000000000002' $$,
  'meta sem aportes pode ser excluída'
);

-- F2: arquivada não registra, altera nem exclui aportes.
update public.financial_goals set archived_at = now(), archived_reason = 'completed'
 where id = 'e0000000-0000-0000-0000-000000000001';
select throws_ok(
  $$ insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on)
     values ('e0000000-0000-0000-0000-000000000001', 'deposit', 100, '2026-12-02') $$,
  '23514', 'Meta arquivada não recebe aportes nem retiradas. Reative a meta antes.',
  'arquivada: aporte recusado'
);
select throws_ok(
  $$ update public.goal_contributions set amount_cents = 1 where kind = 'withdrawal' $$,
  '23514', null, 'arquivada: alterar retirada recusado'
);
select throws_ok(
  $$ delete from public.goal_contributions where kind = 'withdrawal' $$,
  '23514', null, 'arquivada: excluir retirada recusado'
);
select results_eq(
  $$ select saved_cents, archived_reason from public.goal_progress
      where goal_id = 'e0000000-0000-0000-0000-000000000001' $$,
  $$ values (425000::bigint, 'completed'::text) $$,
  'arquivada continua com o saldo calculado e o histórico'
);

-- Reativar volta a aceitar aportes.
update public.financial_goals set archived_at = null, archived_reason = null
 where id = 'e0000000-0000-0000-0000-000000000001';
select lives_ok(
  $$ insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on)
     values ('e0000000-0000-0000-0000-000000000001', 'withdrawal', 100, '2026-12-03') $$,
  'reativada: aceita retirada'
);

-- Isolamento: outra pessoa não vê o progresso.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e2');
select is_empty(
  $$ select 1 from public.goal_progress $$,
  'outra pessoa não vê o progresso das metas alheias'
);

-- Exclusão da conta do usuário apaga até meta arquivada com aportes.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e1');
update public.financial_goals set archived_at = now(), archived_reason = 'cancelled'
 where id = 'e0000000-0000-0000-0000-000000000001';
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000e1';
select is(
  (select count(*)::int from public.goal_contributions
    where goal_id = 'e0000000-0000-0000-0000-000000000001'),
  0, 'excluir a conta do usuário apaga a meta arquivada e os aportes'
);

select * from finish();
rollback;
