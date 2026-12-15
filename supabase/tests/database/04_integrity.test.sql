-- Integridade dentro dos dados do próprio usuário (R1, R8).
begin;
select plan(9);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c@exemplo.test');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');

insert into public.accounts (id, name, type, initial_balance_date) values
  ('30000000-0000-0000-0000-000000000001', 'Corrente', 'checking', '2026-01-01'),
  ('30000000-0000-0000-0000-000000000002', 'Poupança', 'savings', '2026-01-01');
insert into public.financial_goals (id, name, target_cents) values
  ('30000000-0000-0000-0000-000000000003', 'Reserva', 100000);

select throws_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
     values ('30000000-0000-0000-0000-000000000001', 'expense', 100, 'x', '2026-12-01', 'paid', '2026-12-01',
             (select id from public.categories where name = 'Salário')) $$,
  '23514', null, 'despesa com categoria de receita é recusada');

select lives_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
     values ('30000000-0000-0000-0000-000000000001', 'income', 100, 'x', '2026-12-01', 'paid', '2026-12-01',
             (select id from public.categories where name = 'Salário')) $$,
  'receita com categoria de receita é aceita');

select throws_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on)
     values ('30000000-0000-0000-0000-000000000001', 'transfer', 100, 'x', '2026-12-01', 'paid', '2026-12-01') $$,
  '23514', null, 'transferência sem conta de destino é recusada');

select throws_ok(
  $$ insert into public.transactions (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on)
     values ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'transfer', 100, 'x', '2026-12-01', 'paid', '2026-12-01') $$,
  '23514', null, 'transferência para a mesma conta é recusada');

select throws_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
     values ('30000000-0000-0000-0000-000000000001', 'expense', 100, 'x', '2026-12-01', 'pending', '2026-12-01',
             (select id from public.categories where name = 'Moradia')) $$,
  '23514', null, 'pendente com data de pagamento é recusada (P3)');

select throws_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
     values ('30000000-0000-0000-0000-000000000001', 'expense', 0, 'x', '2026-12-01', 'paid', '2026-12-01',
             (select id from public.categories where name = 'Moradia')) $$,
  '23514', null, 'valor zero é recusado');

insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on)
  values ('30000000-0000-0000-0000-000000000003', 'deposit', 5000, '2026-12-01');

select throws_ok(
  $$ insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on)
     values ('30000000-0000-0000-0000-000000000003', 'withdrawal', 5001, '2026-12-02') $$,
  '23514', null, 'retirada maior que o saldo da meta é recusada (R1)');

select lives_ok(
  $$ insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on)
     values ('30000000-0000-0000-0000-000000000003', 'withdrawal', 5000, '2026-12-02') $$,
  'retirada igual ao saldo é aceita');

select throws_ok(
  $$ delete from public.goal_contributions where kind = 'deposit' $$,
  '23514', null, 'excluir o aporte que sustenta uma retirada é recusado');

reset role;
select * from finish();
rollback;
