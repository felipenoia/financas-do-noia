-- Views do painel (Fase 5): segurança, isolamento e regras P1, P2 e P3.
begin;
select plan(12);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Segurança estrutural -------------------------------------------------------

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and not coalesce('security_invoker=true' = any(c.reloptions), false) $$,
  'toda view de public usa security_invoker (o RLS das tabelas vale dentro dela)'
);

select ok(
  not has_table_privilege('anon', 'public.account_balances', 'select')
  and not has_table_privilege('anon', 'public.monthly_summary', 'select'),
  'o papel anônimo não lê as views'
);

select ok(
  not has_table_privilege('authenticated', 'public.account_balances', 'insert,update,delete')
  and not has_table_privilege('authenticated', 'public.monthly_summary', 'insert,update,delete'),
  'as views são só leitura para usuários logados'
);

-- Dados: usuário D (dono) e usuário E (outro) -------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'd@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000e1', 'e@exemplo.test');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1');

insert into public.accounts (id, name, type, initial_balance_cents, initial_balance_date) values
  ('50000000-0000-0000-0000-000000000001', 'Corrente', 'checking', 100000, '2026-12-01'),
  ('50000000-0000-0000-0000-000000000002', 'Poupança', 'savings', 0, '2026-12-01');

insert into public.transactions
  (account_id, destination_account_id, type, amount_cents, description, occurred_on, status, paid_on, category_id)
values
  -- Antes da data do saldo inicial: fica fora do saldo (P1), mas entra no mês de novembro.
  ('50000000-0000-0000-0000-000000000001', null, 'expense', 7000, 'Antiga', '2026-11-30', 'paid', '2026-11-30',
   (select id from public.categories where name = 'Moradia')),
  -- No próprio dia do saldo inicial: conta (P1).
  ('50000000-0000-0000-0000-000000000001', null, 'income', 50000, 'Salário', '2026-12-01', 'paid', '2026-12-01',
   (select id from public.categories where name = 'Salário')),
  ('50000000-0000-0000-0000-000000000001', null, 'expense', 12000, 'Mercado', '2026-12-05', 'paid', '2026-12-05',
   (select id from public.categories where name = 'Alimentação')),
  -- Pendentes: entram nos totais do mês, não no saldo (P2).
  ('50000000-0000-0000-0000-000000000001', null, 'expense', 30000, 'Aluguel', '2026-12-10', 'pending', null,
   (select id from public.categories where name = 'Moradia')),
  ('50000000-0000-0000-0000-000000000001', null, 'income', 8000, 'Freela', '2026-12-20', 'pending', null,
   (select id from public.categories where name = 'Freelance')),
  -- Transferência: muda o saldo das duas contas, não entra nos totais.
  ('50000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', 'transfer', 20000, 'Reserva',
   '2026-12-06', 'paid', '2026-12-06', null);

select results_eq(
  $$ select account_id, balance_cents from public.account_balances order by name $$,
  $$ values ('50000000-0000-0000-0000-000000000001'::uuid, 118000::bigint),
            ('50000000-0000-0000-0000-000000000002'::uuid, 20000::bigint) $$,
  'saldo = inicial + pagos desde a data inicial (inclusive), com transferência nos dois lados (P1, P2)'
);

select results_eq(
  $$ select type::text collate "C", status::text collate "C", sum(total_cents)::bigint
       from public.monthly_summary where month = '2026-12-01'
      group by type, status order by 1, 2 $$,
  $$ values ('expense'::text collate "C", 'paid'::text collate "C", 12000::bigint),
            ('expense', 'pending', 30000),
            ('income', 'paid', 50000),
            ('income', 'pending', 8000) $$,
  'resumo de dezembro separa pagos e pendentes e ignora a transferência (P2)'
);

select is(
  (select sum(total_cents)::bigint from public.monthly_summary
    where month = '2026-11-01' and type = 'expense'),
  7000::bigint,
  'a despesa anterior ao saldo inicial conta no mês em que ocorreu (P1, P3)'
);

select is(
  (select sum(transaction_count)::int from public.monthly_summary where month = '2026-12-01'),
  4,
  'o resumo conta as movimentações de receita e despesa do mês'
);

-- Pagar uma pendente muda o saldo pela data do pagamento (P3).
update public.transactions set status = 'paid', paid_on = '2026-12-11' where description = 'Aluguel';

select is(
  (select balance_cents from public.account_balances
    where account_id = '50000000-0000-0000-0000-000000000001'),
  88000::bigint,
  'ao pagar uma pendente, o saldo da conta diminui'
);

-- Pagamento com data anterior ao saldo inicial não altera o saldo (P1 pela data de pagamento).
update public.transactions set status = 'paid', paid_on = '2026-11-28' where description = 'Freela';

select is(
  (select balance_cents from public.account_balances
    where account_id = '50000000-0000-0000-0000-000000000001'),
  88000::bigint,
  'pagamento antes da data do saldo inicial não altera o saldo'
);

-- Isolamento: E não vê nada de D nas views ------------------------------------

select pg_temp.act_as('00000000-0000-0000-0000-0000000000e1');

select is_empty(
  $$ select 1 from public.account_balances $$,
  'outro usuário não vê saldos de contas alheias'
);

select is_empty(
  $$ select 1 from public.monthly_summary $$,
  'outro usuário não vê o resumo mensal alheio'
);

select is_empty(
  $$ select 1 from public.account_balances where account_id = '50000000-0000-0000-0000-000000000001' $$,
  'nem filtrando pelo id da conta alheia'
);

select * from finish();
rollback;
