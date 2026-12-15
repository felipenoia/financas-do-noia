-- Fase 12, exclusão de conta (R5, F4): a cascata de user_id leva todos os
-- dados do app, inclusive metas com aportes e retiradas e compras parceladas,
-- sem tocar em outro usuário, e as checagens continuam valendo para o app.
-- O caminho real (o Auth apagando com o papel supabase_auth_admin, que este
-- teste não pode assumir) é coberto pelo teste de ponta a ponta account.spec.ts.
begin;
select plan(8);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'sai@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'fica@exemplo.test');

-- Os dois usuários criam dados pelo caminho normal (RLS e gatilhos ativos).
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1');
insert into public.accounts (id, name, type, initial_balance_date)
  values ('d1000000-0000-0000-0000-000000000001', 'Conta', 'checking', '2026-01-01');
insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
  values ('d1000000-0000-0000-0000-000000000001', 'expense', 1000, 'Mercado', '2026-12-01', 'paid', '2026-12-01',
          (select id from public.categories where name = 'Alimentação'));
insert into public.cards (id, name, limit_cents, closing_day, due_day, payment_account_id)
  values ('d1000000-0000-0000-0000-000000000002', 'Cartão', 500000, 10, 20, 'd1000000-0000-0000-0000-000000000001');
select public.create_card_purchase('d1000000-0000-0000-0000-000000000002',
  (select id from public.categories where name = 'Compras'), 'TV', '2026-12-01', 300000, 10, null);
insert into public.financial_goals (id, name, target_cents) values ('d1000000-0000-0000-0000-000000000003', 'Viagem', 100000);
insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on) values
  ('d1000000-0000-0000-0000-000000000003', 'deposit', 5000, '2026-12-01'),
  ('d1000000-0000-0000-0000-000000000003', 'withdrawal', 3000, '2026-12-02');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2');
insert into public.financial_goals (id, name, target_cents) values ('d2000000-0000-0000-0000-000000000003', 'Carro', 100000);
insert into public.goal_contributions (goal_id, kind, amount_cents, occurred_on) values
  ('d2000000-0000-0000-0000-000000000003', 'deposit', 5000, '2026-12-01'),
  ('d2000000-0000-0000-0000-000000000003', 'withdrawal', 3000, '2026-12-02');

-- Controle: para o app, apagar o aporte e deixar a meta negativa continua proibido.
select throws_ok(
  $$ delete from public.goal_contributions where goal_id = 'd2000000-0000-0000-0000-000000000003' and kind = 'deposit' $$,
  '23514', 'A retirada é maior que o saldo da meta',
  'o app continua sem poder deixar a meta negativa'
);

reset role;
select ok(
  (select count(*) from public.card_transactions where user_id = '00000000-0000-0000-0000-0000000000d1') = 10,
  'controle: a compra parcelada existe (10 parcelas)'
);

select lives_ok(
  $$ delete from auth.users where id = '00000000-0000-0000-0000-0000000000d1' $$,
  'apagar o usuário leva metas, retiradas e compras parceladas'
);
select lives_ok($$ set constraints all immediate $$, 'as checagens adiadas também passam');

select is(
  (select count(*)::int from (
    select user_id from public.accounts union all select user_id from public.categories
    union all select user_id from public.transactions union all select user_id from public.cards
    union all select user_id from public.card_invoices union all select user_id from public.card_purchases
    union all select user_id from public.card_transactions union all select user_id from public.import_batches
    union all select user_id from public.financial_goals union all select user_id from public.goal_contributions
    union all select id from public.profiles
  ) t where t.user_id = '00000000-0000-0000-0000-0000000000d1'),
  0,
  'nenhuma linha do usuário excluído sobrou'
);
select is(
  (select count(*)::int from public.goal_contributions where user_id = '00000000-0000-0000-0000-0000000000d2'),
  2,
  'os dados da outra pessoa ficam intactos'
);

-- O atalho da migration vale só para o Auth: o app (authenticated) segue igual.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2');
select throws_ok(
  $$ delete from public.goal_contributions where goal_id = 'd2000000-0000-0000-0000-000000000003' and kind = 'deposit' $$,
  '23514', 'A retirada é maior que o saldo da meta',
  'depois da exclusão de outra conta, a regra da meta segue igual'
);
reset role;
select ok(
  (select prosrc like '%current_user = ''supabase_auth_admin''%' from pg_proc where proname = 'check_goal_balance')
  and (select prosrc like '%current_user = ''supabase_auth_admin''%' from pg_proc where proname = 'check_purchase_installments'),
  'os gatilhos de meta e de parcelas ignoram só exclusões feitas pelo Auth'
);

select * from finish();
rollback;
