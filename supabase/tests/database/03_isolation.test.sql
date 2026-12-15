-- Isolamento real entre usuários (regra fundamental do projeto, seção 6):
-- B não vê, não altera, não exclui e não referencia dados de A, nas 11 tabelas.
-- E ninguém grava dados em nome de outro usuário.
begin;
select plan(48);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Dados de A, gravados como administrador (ignora RLS) só para preparar o teste.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@exemplo.test'), ('00000000-0000-0000-0000-00000000000b', 'b@exemplo.test');
insert into public.accounts (id, user_id, name, type, initial_balance_date) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Conta A', 'checking', '2026-01-01'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Poupança A', 'savings', '2026-01-01');
insert into public.accounts (id, user_id, name, type, initial_balance_date) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Conta B', 'checking', '2026-01-01');
insert into public.cards (id, user_id, name, limit_cents, closing_day, due_day, payment_account_id)
  values ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'Cartão A', 500000, 5, 12, '10000000-0000-0000-0000-000000000001');
insert into public.card_invoices (id, user_id, card_id, reference_month, closing_date, due_date)
  values ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000003', '2026-12-01', '2026-12-05', '2026-12-12');
insert into public.import_batches (id, user_id, account_id, file_name, file_type, file_sha256)
  values ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'extrato.ofx', 'ofx', repeat('a', 64));
insert into public.transactions (id, user_id, account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
  values ('10000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'expense', 12345, 'Mercado', '2026-12-10', 'paid', '2026-12-10',
          (select id from public.categories where user_id = '00000000-0000-0000-0000-00000000000a' and name = 'Alimentação'));
insert into public.card_purchases (id, user_id, card_id, category_id, description, purchase_date, total_cents, installment_count)
  values ('10000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000003', (select id from public.categories where user_id = '00000000-0000-0000-0000-00000000000a' and name = 'Compras'),
          'Geladeira', '2026-12-01', 300000, 3);
insert into public.card_transactions (id, user_id, card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on, description)
  values ('10000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004', 'installment', '10000000-0000-0000-0000-000000000007', 1, 100000, '2026-12-01', 'Geladeira 1/3');
insert into public.financial_goals (id, user_id, name, target_cents) values ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-00000000000a', 'Viagem', 1000000);
insert into public.goal_contributions (id, user_id, goal_id, kind, amount_cents, occurred_on)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000009', 'deposit', 50000, '2026-12-01');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select ok((select count(*) from public.accounts) = 2, 'A vê as próprias contas (controle do teste)');
select isnt_empty($$ update public.accounts set name = 'Conta A2' where id = '10000000-0000-0000-0000-000000000001' returning 1 $$, 'A altera a própria conta (controle: o teste de alteração não é vazio por engano)');
select isnt_empty($$ update public.profiles set full_name = 'A' where id = '00000000-0000-0000-0000-00000000000a' returning 1 $$, 'A altera o próprio perfil (controle)');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is_empty($$ select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a' $$, 'profiles: B não vê dados de A');
select is_empty($$ update public.profiles set full_name = 'invasor' where id = '00000000-0000-0000-0000-00000000000a' returning 1 $$, 'profiles: B não altera dados de A');
select is_empty($$ select 1 from public.accounts where id = '10000000-0000-0000-0000-000000000001' $$, 'accounts: B não vê dados de A');
select is_empty($$ update public.accounts set name = 'invasor' where id = '10000000-0000-0000-0000-000000000001' returning 1 $$, 'accounts: B não altera dados de A');
select is_empty($$ delete from public.accounts where id = '10000000-0000-0000-0000-000000000001' returning 1 $$, 'accounts: B não exclui dados de A');
select is_empty($$ select 1 from public.categories where user_id = '00000000-0000-0000-0000-00000000000a' $$, 'categories: B não vê dados de A');
select is_empty($$ update public.categories set name = 'invasor' where user_id = '00000000-0000-0000-0000-00000000000a' returning 1 $$, 'categories: B não altera dados de A');
select is_empty($$ delete from public.categories where user_id = '00000000-0000-0000-0000-00000000000a' returning 1 $$, 'categories: B não exclui dados de A');
select is_empty($$ select 1 from public.cards where id = '10000000-0000-0000-0000-000000000003' $$, 'cards: B não vê dados de A');
select is_empty($$ update public.cards set name = 'invasor' where id = '10000000-0000-0000-0000-000000000003' returning 1 $$, 'cards: B não altera dados de A');
select is_empty($$ delete from public.cards where id = '10000000-0000-0000-0000-000000000003' returning 1 $$, 'cards: B não exclui dados de A');
select is_empty($$ select 1 from public.card_invoices where id = '10000000-0000-0000-0000-000000000004' $$, 'card_invoices: B não vê dados de A');
select is_empty($$ update public.card_invoices set due_date = due_date where id = '10000000-0000-0000-0000-000000000004' returning 1 $$, 'card_invoices: B não altera dados de A');
select is_empty($$ delete from public.card_invoices where id = '10000000-0000-0000-0000-000000000004' returning 1 $$, 'card_invoices: B não exclui dados de A');
select is_empty($$ select 1 from public.import_batches where id = '10000000-0000-0000-0000-000000000005' $$, 'import_batches: B não vê dados de A');
select is_empty($$ update public.import_batches set rows_total = 0 where id = '10000000-0000-0000-0000-000000000005' returning 1 $$, 'import_batches: B não altera dados de A');
select is_empty($$ delete from public.import_batches where id = '10000000-0000-0000-0000-000000000005' returning 1 $$, 'import_batches: B não exclui dados de A');
select is_empty($$ select 1 from public.transactions where id = '10000000-0000-0000-0000-000000000006' $$, 'transactions: B não vê dados de A');
select is_empty($$ update public.transactions set description = 'invasor' where id = '10000000-0000-0000-0000-000000000006' returning 1 $$, 'transactions: B não altera dados de A');
select is_empty($$ delete from public.transactions where id = '10000000-0000-0000-0000-000000000006' returning 1 $$, 'transactions: B não exclui dados de A');
select is_empty($$ select 1 from public.card_purchases where id = '10000000-0000-0000-0000-000000000007' $$, 'card_purchases: B não vê dados de A');
select is_empty($$ update public.card_purchases set description = 'invasor' where id = '10000000-0000-0000-0000-000000000007' returning 1 $$, 'card_purchases: B não altera dados de A');
select is_empty($$ delete from public.card_purchases where id = '10000000-0000-0000-0000-000000000007' returning 1 $$, 'card_purchases: B não exclui dados de A');
select is_empty($$ select 1 from public.card_transactions where id = '10000000-0000-0000-0000-000000000008' $$, 'card_transactions: B não vê dados de A');
select is_empty($$ update public.card_transactions set description = 'invasor' where id = '10000000-0000-0000-0000-000000000008' returning 1 $$, 'card_transactions: B não altera dados de A');
select is_empty($$ delete from public.card_transactions where id = '10000000-0000-0000-0000-000000000008' returning 1 $$, 'card_transactions: B não exclui dados de A');
select is_empty($$ select 1 from public.financial_goals where id = '10000000-0000-0000-0000-000000000009' $$, 'financial_goals: B não vê dados de A');
select is_empty($$ update public.financial_goals set name = 'invasor' where id = '10000000-0000-0000-0000-000000000009' returning 1 $$, 'financial_goals: B não altera dados de A');
select is_empty($$ delete from public.financial_goals where id = '10000000-0000-0000-0000-000000000009' returning 1 $$, 'financial_goals: B não exclui dados de A');
select is_empty($$ select 1 from public.goal_contributions where id = '10000000-0000-0000-0000-00000000000a' $$, 'goal_contributions: B não vê dados de A');
select is_empty($$ update public.goal_contributions set notes = 'invasor' where id = '10000000-0000-0000-0000-00000000000a' returning 1 $$, 'goal_contributions: B não altera dados de A');
select is_empty($$ delete from public.goal_contributions where id = '10000000-0000-0000-0000-00000000000a' returning 1 $$, 'goal_contributions: B não exclui dados de A');
select throws_ok($$ insert into public.accounts (user_id, name, type, initial_balance_date) values ('00000000-0000-0000-0000-00000000000a', 'x', 'checking', '2026-01-01') $$, '42501', null, 'accounts: B não grava em nome de A');
select throws_ok($$ insert into public.categories (user_id, name, kind) values ('00000000-0000-0000-0000-00000000000a', 'x', 'expense') $$, '42501', null, 'categories: B não grava em nome de A');
select throws_ok($$ insert into public.cards (user_id, name, limit_cents, closing_day, due_day) values ('00000000-0000-0000-0000-00000000000a', 'x', 1, 1, 2) $$, '42501', null, 'cards: B não grava em nome de A');
select throws_ok($$ insert into public.financial_goals (user_id, name, target_cents) values ('00000000-0000-0000-0000-00000000000a', 'x', 1) $$, '42501', null, 'financial_goals: B não grava em nome de A');
select throws_ok($$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id) values ('10000000-0000-0000-0000-000000000001', 'expense', 100, 'x', '2026-12-01', 'paid', '2026-12-01', (select id from public.categories where name = 'Outros' and kind = 'expense')) $$, '23503', null, 'transação de B na conta de A: recusado pela FK composta');
select throws_ok($$ insert into public.transactions (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'transfer', 100, 'x', '2026-12-01', 'paid', '2026-12-01') $$, '23503', null, 'transferência de B para a conta de A: recusado pela FK composta');
select throws_ok($$ insert into public.cards (name, limit_cents, closing_day, due_day, payment_account_id) values ('x', 1, 1, 2, '10000000-0000-0000-0000-000000000001') $$, '23503', null, 'cartão de B pago pela conta de A: recusado pela FK composta');
select throws_ok($$ insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on) values ('10000000-0000-0000-0000-000000000009', 'deposit', 1, '2026-12-01') $$, '23503', null, 'aporte de B na meta de A: recusado pela FK composta');
select throws_ok($$ insert into public.card_invoices (card_id, reference_month, closing_date, due_date) values ('10000000-0000-0000-0000-000000000003', '2027-01-01', '2027-01-05', '2027-01-12') $$, '23503', null, 'fatura de B no cartão de A: recusado pela FK composta');
select throws_ok($$ update public.accounts set user_id = '00000000-0000-0000-0000-00000000000a' where id = '20000000-0000-0000-0000-000000000001' $$, '42501', null, 'B não transfere a própria conta para A');
select is((select count(*)::int from public.categories), 18, 'B vê só as próprias 18 categorias');
reset role;
set local role anon;
select throws_ok($$ select 1 from public.accounts $$, '42501', null, 'anônimo não lê contas');
select throws_ok($$ select 1 from public.profiles $$, '42501', null, 'anônimo não lê perfis');
reset role;
select * from finish();
rollback;
