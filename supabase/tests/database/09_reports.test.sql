-- Relatórios (Fase 9): resumo por conta e saldo no fim de cada mês.
begin;
select plan(14);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Segurança estrutural -------------------------------------------------------

select ok(
  not has_table_privilege('anon', 'public.monthly_account_summary', 'select')
  and not has_table_privilege('authenticated', 'public.monthly_account_summary', 'insert,update,delete'),
  'o resumo por conta é só leitura e fechado ao papel anônimo'
);

select ok(
  not has_function_privilege('anon', 'public.balance_history(date, date, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.balance_history(date, date, uuid)', 'execute'),
  'balance_history só pode ser chamada por usuários logados'
);

-- Dados: usuário R (dono) e usuário S (outro) -------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a9', 'r@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000b9', 's@exemplo.test');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9');

insert into public.accounts (id, name, type, initial_balance_cents, initial_balance_date) values
  ('90000000-0000-0000-0000-000000000001', 'Corrente', 'checking', 100000, '2026-10-15'),
  ('90000000-0000-0000-0000-000000000002', 'Poupança', 'savings', 50000, '2026-11-01'),
  ('90000000-0000-0000-0000-000000000003', 'Antiga', 'checking', 7000, '2026-10-01');

insert into public.transactions
  (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
values
  -- Outubro, conta corrente.
  ('90000000-0000-0000-0000-000000000001', null, 'income', 300000, 'Salário out', '2026-10-20', 'paid', '2026-10-20',
   (select id from public.categories where name = 'Salário')),
  -- Antes do saldo inicial: entra no resumo de outubro, não no saldo (P1).
  ('90000000-0000-0000-0000-000000000001', null, 'expense', 9000, 'Antes do início', '2026-10-10', 'paid', '2026-10-10',
   (select id from public.categories where name = 'Moradia')),
  -- Novembro: despesa na corrente, despesa pendente na poupança, transferência.
  ('90000000-0000-0000-0000-000000000001', null, 'expense', 40000, 'Mercado nov', '2026-11-05', 'paid', '2026-11-05',
   (select id from public.categories where name = 'Alimentação')),
  ('90000000-0000-0000-0000-000000000002', null, 'expense', 15000, 'Taxa nov', '2026-11-08', 'pending', null,
   (select id from public.categories where name = 'Impostos')),
  ('90000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000002', 'transfer', 20000, 'Reserva',
   '2026-11-10', 'paid', '2026-11-10', null),
  -- Dezembro: receita paga só em janeiro (o saldo muda em janeiro, P3).
  ('90000000-0000-0000-0000-000000000002', null, 'income', 12000, 'Rendimento', '2026-12-28', 'paid', '2027-01-02',
   (select id from public.categories where name = 'Investimentos'));

-- Conta arquivada: fica fora do saldo total, mas pode ser consultada sozinha.
update public.accounts set archived_at = now() where id = '90000000-0000-0000-0000-000000000003';

-- Resumo por conta ------------------------------------------------------------

select results_eq(
  $$ select month, type::text collate "C", sum(total_cents)::bigint
       from public.monthly_account_summary group by month, type order by 1, 2 $$,
  $$ select month, type::text collate "C", sum(total_cents)::bigint
       from public.monthly_summary group by month, type order by 1, 2 $$,
  'somando as contas, o resumo por conta é igual ao resumo do painel'
);

select results_eq(
  $$ select account_id, status::text collate "C", total_cents
       from public.monthly_account_summary
      where month = '2026-11-01' and type = 'expense' order by total_cents $$,
  $$ values ('90000000-0000-0000-0000-000000000002'::uuid, 'pending'::text collate "C", 15000::bigint),
            ('90000000-0000-0000-0000-000000000001'::uuid, 'paid', 40000::bigint) $$,
  'novembro separa as despesas por conta e situação, sem a transferência'
);

select is(
  (select sum(total_cents)::bigint from public.monthly_account_summary
    where month = '2026-12-01' and type = 'income'
      and category_id = (select id from public.categories where name = 'Investimentos')),
  12000::bigint,
  'a receita paga em janeiro conta no mês em que ocorreu, na sua categoria (P3)'
);

-- Saldo no fim de cada mês ----------------------------------------------------

select results_eq(
  $$ select month, balance_cents from public.balance_history('2026-09-01', '2027-01-01') $$,
  $$ values ('2026-09-01'::date, 0::bigint),
            ('2026-10-01', 400000),
            ('2026-11-01', 410000),
            ('2026-12-01', 410000),
            ('2027-01-01', 422000) $$,
  'saldo total das contas ativas no fim de cada mês (P1, P2, P3, D-54)'
);

select is(
  (select balance_cents from public.balance_history('2027-01-01', '2027-01-01')),
  (select sum(balance_cents)::bigint from public.account_balances where archived_at is null),
  'no último mês, o saldo é igual ao saldo total do painel'
);

select results_eq(
  $$ select month, balance_cents
       from public.balance_history('2026-10-01', '2026-12-01', '90000000-0000-0000-0000-000000000002') $$,
  $$ values ('2026-10-01'::date, 0::bigint), ('2026-11-01', 70000), ('2026-12-01', 70000) $$,
  'por conta: a poupança recebe a transferência e não perde a despesa pendente'
);

select results_eq(
  $$ select balance_cents
       from public.balance_history('2026-10-01', '2026-10-01', '90000000-0000-0000-0000-000000000003') $$,
  $$ values (7000::bigint) $$,
  'uma conta arquivada pode ser consultada sozinha'
);

select throws_ok(
  $$ select * from public.balance_history('2026-12-01', '2026-11-01') $$,
  '22023', null,
  'recusa intervalo invertido'
);

select throws_ok(
  $$ select * from public.balance_history('2026-12-15', '2027-01-01') $$,
  '22023', null,
  'recusa data que não é o primeiro dia do mês'
);

select throws_ok(
  $$ select * from public.balance_history('2017-01-01', '2027-01-01') $$,
  '22023', null,
  'recusa intervalo maior que 120 meses'
);

-- Isolamento ------------------------------------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b9');

select is_empty(
  $$ select 1 from public.monthly_account_summary $$,
  'outro usuário não vê o resumo por conta alheio'
);

select results_eq(
  $$ select balance_cents
       from public.balance_history('2026-12-01', '2026-12-01', '90000000-0000-0000-0000-000000000001') $$,
  $$ values (0::bigint) $$,
  'nem pedindo o saldo de uma conta alheia pelo id'
);

select * from finish();
rollback;
