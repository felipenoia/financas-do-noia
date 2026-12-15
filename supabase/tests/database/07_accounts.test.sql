-- Contas bancárias (Fase 7): transferências nos saldos, conta arquivada e
-- exclusão de conta com histórico.
begin;
select plan(11);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'a7@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000b7', 'b7@exemplo.test');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a7');

insert into public.accounts (id, name, type, initial_balance_cents, initial_balance_date) values
  ('70000000-0000-0000-0000-000000000001', 'Corrente', 'checking', 100000, '2026-12-01'),
  ('70000000-0000-0000-0000-000000000002', 'Poupança', 'savings', 0, '2026-12-10'),
  ('70000000-0000-0000-0000-000000000003', 'Vazia', 'wallet', 0, '2026-12-01');

-- Transferência depois das duas datas iniciais: conta nos dois lados.
insert into public.transactions (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on)
  values ('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'transfer', 30000,
          'Reserva', '2026-12-12', 'paid', '2026-12-12');
-- Transferência antes da data inicial da poupança: só sai da corrente (P1).
insert into public.transactions (id, account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on)
  values ('70000000-0000-0000-0000-0000000000f1', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002',
          'transfer', 5000, 'Antiga', '2026-12-05', 'paid', '2026-12-05');

select results_eq(
  $$ select account_id::text, balance_cents from public.account_balances
     where account_id in ('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002')
     order by account_id $$,
  $$ values ('70000000-0000-0000-0000-000000000001', 65000::bigint), ('70000000-0000-0000-0000-000000000002', 30000::bigint) $$,
  'transferência sai da origem e entra no destino, respeitando a data inicial de cada conta (P1)');

select is(
  (select sum(balance_cents) from public.account_balances
   where account_id in ('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002')),
  95000::numeric,
  'só a transferência anterior à data inicial do destino reduz o total');

-- Despesa numa terceira conta, para tentar movê-la depois.
insert into public.transactions (id, account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
  select '70000000-0000-0000-0000-0000000000e1', '70000000-0000-0000-0000-000000000003', 'expense', 1000, 'Café',
         '2026-12-12', 'paid', '2026-12-12', id
  from public.categories where kind = 'expense' limit 1;

-- Arquivar a poupança.
update public.accounts set archived_at = now() where id = '70000000-0000-0000-0000-000000000002';

select throws_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
     select '70000000-0000-0000-0000-000000000002', 'expense', 100, 'x', '2026-12-13', 'paid', '2026-12-13', id
     from public.categories where kind = 'expense' limit 1 $$,
  '23514', null, 'conta arquivada não recebe movimentação nova');

select throws_ok(
  $$ insert into public.transactions (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on)
     values ('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'transfer', 100, 'x', '2026-12-13', 'paid', '2026-12-13') $$,
  '23514', null, 'transferência para conta arquivada é recusada');

select throws_ok(
  $$ update public.transactions set account_id = '70000000-0000-0000-0000-000000000002'
     where id = '70000000-0000-0000-0000-0000000000e1' $$,
  '23514', null, 'movimentação existente não pode ser movida para conta arquivada');

select lives_ok(
  $$ update public.transactions set description = 'Reserva antiga', amount_cents = 6000
     where id = '70000000-0000-0000-0000-0000000000f1' $$,
  'movimentação antiga de conta arquivada pode ser editada sem trocar a conta');

select is(
  (select balance_cents from public.account_balances where account_id = '70000000-0000-0000-0000-000000000002'),
  30000::bigint,
  'conta arquivada continua com saldo calculado');

-- Desarquivar libera de novo.
update public.accounts set archived_at = null where id = '70000000-0000-0000-0000-000000000002';
select lives_ok(
  $$ insert into public.transactions (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on)
     values ('70000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', 'transfer', 100, 'Volta', '2026-12-13', 'paid', '2026-12-13') $$,
  'conta desarquivada volta a aceitar movimentações');

select throws_ok(
  $$ delete from public.accounts where id = '70000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'conta com movimentações não pode ser excluída');

-- B não arquiva nem exclui a conta de A (RLS: nenhuma linha afetada).
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b7');
update public.accounts set archived_at = now() where id = '70000000-0000-0000-0000-000000000003';
delete from public.accounts where id = '70000000-0000-0000-0000-000000000003';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a7');
select results_eq(
  $$ select archived_at is null from public.accounts where id = '70000000-0000-0000-0000-000000000003' $$,
  $$ values (true) $$,
  'outra pessoa não arquiva nem exclui a conta');

select ok(
  not has_function_privilege('authenticated', 'public.check_account_active()', 'execute'),
  'a função do gatilho não é executável pela API');

select * from finish();
rollback;
