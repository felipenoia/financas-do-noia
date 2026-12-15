-- Importação de extratos (Fase 8): gravação tudo ou nada, FITID único,
-- alteração marcada pelo gatilho, desfazer preservando alterações e isolamento.
begin;
select plan(16);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a8', 'a8@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000b8', 'b8@exemplo.test');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a8');

insert into public.accounts (id, name, type, initial_balance_cents, initial_balance_date) values
  ('80000000-0000-0000-0000-000000000001', 'Corrente', 'checking', 0, '2026-01-01');

create temp table cats on commit drop as
  select
    (select id from public.categories where kind = 'expense' and name = 'Alimentação') as food,
    (select id from public.categories where kind = 'income' and name = 'Salário') as salary;
grant select on cats to authenticated;

create function pg_temp.rows(food uuid, salary uuid) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('type', 'expense', 'amount_cents', 3590, 'description', 'Padaria',
      'occurred_on', '2026-12-02', 'category_id', food, 'external_id', 'FIT-1', 'dedupe_hash', repeat('a', 64)),
    jsonb_build_object('type', 'income', 'amount_cents', 500000, 'description', 'Salário',
      'occurred_on', '2026-12-05', 'category_id', salary, 'external_id', 'FIT-2', 'dedupe_hash', repeat('b', 64)),
    jsonb_build_object('type', 'expense', 'amount_cents', 1200, 'description', 'Café',
      'occurred_on', '2026-12-09', 'category_id', food, 'external_id', 'FIT-3', 'dedupe_hash', repeat('c', 64))
  );
$$;

create temp table batch on commit drop as
  select public.confirm_import('80000000-0000-0000-0000-000000000001', 'extrato.ofx', 'ofx', repeat('f', 64), 4,
    pg_temp.rows((select food from cats), (select salary from cats))) as id;
grant select on batch to authenticated;

select results_eq(
  $$ select rows_total, rows_imported, rows_skipped, period_start, period_end from public.import_batches where id = (select id from batch) $$,
  $$ values (4, 3, 1, '2026-12-02'::date, '2026-12-09'::date) $$,
  'o lote registra totais e período');

select results_eq(
  $$ select count(*)::int, bool_and(status = 'paid' and paid_on = occurred_on) from public.transactions where import_batch_id = (select id from batch) $$,
  $$ values (3, true) $$,
  'as movimentações entram pagas, na data do extrato, ligadas ao lote');

select is(
  (select balance_cents from public.account_balances where account_id = '80000000-0000-0000-0000-000000000001'),
  495210::bigint,
  'o saldo da conta reflete a importação');

-- Reimportar o mesmo FITID: nada é gravado, nem o lote.
select throws_ok(
  $$ select public.confirm_import('80000000-0000-0000-0000-000000000001', 'de novo.ofx', 'ofx', repeat('f', 64), 3,
       pg_temp.rows((select food from cats), (select salary from cats))) $$,
  '23505', null, 'o mesmo FITID não entra duas vezes na conta');
select is((select count(*)::int from public.import_batches), 1, 'a falha não deixa lote pela metade');

select throws_ok(
  $$ select public.confirm_import('80000000-0000-0000-0000-000000000001', 'x.csv', 'csv', repeat('e', 64), 1,
       jsonb_build_array(jsonb_build_object('type', 'expense', 'amount_cents', 100, 'description', 'x',
         'occurred_on', '2026-12-01', 'category_id', (select salary from cats), 'external_id', null, 'dedupe_hash', repeat('d', 64)))) $$,
  '23514', null, 'categoria do tipo errado recusa o lote inteiro');

select throws_ok(
  $$ select public.confirm_import('80000000-0000-0000-0000-000000000001', 'x.csv', 'csv', repeat('e', 64), 0, '[]'::jsonb) $$,
  '22023', null, 'lote vazio é recusado');

-- Alterar uma linha importada marca user_modified_at pelo gatilho.
update public.transactions set category_id = (select id from public.categories where kind = 'expense' and name = 'Lazer')
  where external_id = 'FIT-3';
select isnt(
  (select user_modified_at from public.transactions where external_id = 'FIT-3'), null,
  'linha importada alterada fica marcada como alterada pelo usuário');
select is(
  (select user_modified_at from public.transactions where external_id = 'FIT-1'), null,
  'linhas não alteradas continuam sem marca');

-- B não desfaz o lote de A.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b8');
select throws_ok(
  $$ select * from public.undo_import((select id from batch)) $$,
  'P0002', null, 'outra pessoa não desfaz a importação');
select throws_ok(
  $$ select public.confirm_import('80000000-0000-0000-0000-000000000001', 'x.ofx', 'ofx', repeat('e', 64), 1,
       jsonb_build_array(jsonb_build_object('type', 'expense', 'amount_cents', 100, 'description', 'x',
         'occurred_on', '2026-12-01', 'category_id', (select food from cats), 'external_id', null, 'dedupe_hash', repeat('d', 64)))) $$,
  '23503', null, 'outra pessoa não importa para a conta de A');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a8');

select results_eq(
  $$ select removed, kept from public.undo_import((select id from batch)) $$,
  $$ values (2, 1) $$,
  'desfazer remove as não alteradas e mantém a alterada');
select results_eq(
  $$ select undone_at is not null, rows_removed_on_undo, rows_kept_on_undo from public.import_batches where id = (select id from batch) $$,
  $$ values (true, 2, 1) $$,
  'o lote fica marcado como desfeito, com as contagens');
select throws_ok(
  $$ select * from public.undo_import((select id from batch)) $$,
  'P0002', null, 'não é possível desfazer duas vezes');

select is(public.remove_kept_import_rows((select id from batch)), 1, 'as mantidas podem ser removidas depois');

select ok(
  not has_function_privilege('anon', 'public.confirm_import(uuid, text, text, text, integer, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.undo_import(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.mark_import_user_modified()', 'execute'),
  'funções fechadas para o papel anônimo; gatilho não executável pela API');

select * from finish();
rollback;
