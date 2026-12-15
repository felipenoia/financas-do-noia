-- Categorias personalizadas (Fase 6): tipo imutável, nome único por tipo,
-- exclusão bloqueada quando há movimentações.
begin;
select plan(5);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'f@exemplo.test');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1');

insert into public.categories (id, name, kind) values
  ('60000000-0000-0000-0000-000000000001', 'Pets', 'expense');
insert into public.accounts (id, name, type, initial_balance_date) values
  ('60000000-0000-0000-0000-000000000002', 'Corrente', 'checking', '2026-01-01');

select throws_ok(
  $$ update public.categories set kind = 'income' where id = '60000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'o tipo da categoria não pode ser trocado');

select lives_ok(
  $$ update public.categories set name = 'Animais', color = '#FCD34D' where id = '60000000-0000-0000-0000-000000000001' $$,
  'nome e cor podem ser alterados');

select throws_ok(
  $$ insert into public.categories (name, kind) values ('animais', 'expense') $$,
  '23505', null, 'nome repetido no mesmo tipo é recusado, sem diferenciar maiúsculas');

insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
  values ('60000000-0000-0000-0000-000000000002', 'expense', 5000, 'Ração', '2026-12-01', 'paid', '2026-12-01',
          '60000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ delete from public.categories where id = '60000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'categoria com movimentações não pode ser excluída');

select ok(
  not has_function_privilege('authenticated', 'public.prevent_category_kind_change()', 'execute'),
  'a função do gatilho não é executável pela API');

select * from finish();
rollback;
