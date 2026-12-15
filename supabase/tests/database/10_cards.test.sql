-- Cartões (Fase 10): datas de fatura (P4), parcelas, fatura fechada (R6),
-- exemplo completo de F1, limite, resumo mensal e isolamento.
begin;
select plan(42);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- "Hoje" controlado pelo teste (a troca é desfeita no rollback do fim).
create or replace function public.app_today() returns date
language sql stable security invoker set search_path = ''
as $$ select current_setting('test.today')::date $$;
select set_config('test.today', '2027-01-05', true);

-- Datas padrão (P4) -------------------------------------------------------------

select results_eq(
  $$ select closing_date, due_date from public.invoice_default_dates(31, 10, '2027-02-01') $$,
  $$ values ('2027-02-28'::date, '2027-03-10'::date) $$,
  'dia 31 em fevereiro vira o último dia; vencimento antes do fechamento vai para o mês seguinte'
);
select results_eq(
  $$ select closing_date, due_date from public.invoice_default_dates(5, 15, '2027-04-01') $$,
  $$ values ('2027-04-05'::date, '2027-04-15'::date) $$,
  'vencimento depois do fechamento fica no mesmo mês'
);
select results_eq(
  $$ select closing_date, due_date from public.invoice_default_dates(25, 31, '2027-04-01') $$,
  $$ values ('2027-04-25'::date, '2027-04-30'::date) $$,
  'vencimento no dia 31 de um mês de 30 dias vira o dia 30'
);

-- Segurança estrutural ----------------------------------------------------------

select ok(
  not has_table_privilege('anon', 'public.invoice_totals', 'select')
  and not has_table_privilege('anon', 'public.card_limits', 'select')
  and not has_table_privilege('authenticated', 'public.invoice_totals', 'insert,update,delete'),
  'views de fatura e limite: só leitura e fechadas ao anônimo'
);
select ok(
  not has_function_privilege('anon', 'public.create_card_purchase(uuid, uuid, text, date, bigint, integer, text)', 'execute')
  and not has_function_privilege('anon', 'public.cancel_card_purchase(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.guard_closed_invoice_lines()', 'execute'),
  'funções de cartão fechadas ao anônimo; gatilhos sem execução direta'
);

-- Dados: usuário C (dono) e usuário O (outro) -------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'c@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000c2', 'o@exemplo.test');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');

insert into public.accounts (id, name, type, initial_balance_cents, initial_balance_date) values
  ('c0000000-0000-0000-0000-00000000000a', 'Corrente', 'checking', 1000000, '2027-01-01');
insert into public.cards (id, name, limit_cents, closing_day, due_day, payment_account_id) values
  ('c0000000-0000-0000-0000-000000000001', 'Cartão F1', 500000, 25, 5, 'c0000000-0000-0000-0000-00000000000a'),
  ('c0000000-0000-0000-0000-000000000002', 'Cartão parcelas', 1000000, 10, 20, null);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

-- Fatura e parcelas -------------------------------------------------------------

insert into ids
select 'parcelada', public.create_card_purchase(
  'c0000000-0000-0000-0000-000000000002',
  (select id from public.categories where name = 'Compras'),
  'Geladeira', '2027-01-09', 10000, 3, null);

select results_eq(
  $$ select i.reference_month, ct.installment_number::int, ct.amount_cents, ct.posted_on
       from public.card_transactions ct join public.card_invoices i on i.id = ct.invoice_id
      where ct.purchase_id = (select id from ids where name = 'parcelada')
      order by ct.installment_number $$,
  $$ values ('2027-01-01'::date, 1, 3334::bigint, '2027-01-09'::date),
            ('2027-02-01', 2, 3333, '2027-02-09'),
            ('2027-03-01', 3, 3333, '2027-03-09') $$,
  'R$ 100,00 em 3x: 33,34 + 33,33 + 33,33, uma parcela por fatura'
);

insert into ids
select 'no fechamento', public.create_card_purchase(
  'c0000000-0000-0000-0000-000000000002',
  (select id from public.categories where name = 'Lazer'),
  'Cinema', '2027-01-10', 5000, 1, null);

select is(
  (select i.reference_month from public.card_transactions ct
     join public.card_invoices i on i.id = ct.invoice_id
    where ct.purchase_id = (select id from ids where name = 'no fechamento')),
  '2027-02-01'::date,
  'compra no dia do fechamento entra na fatura seguinte (D-58)'
);

select throws_ok(
  $$ select public.create_card_purchase('c0000000-0000-0000-0000-000000000002',
       (select id from public.categories where name = 'Lazer'), 'X', '2027-01-09', 5000, 49, null) $$,
  '22023', null, 'recusa mais de 48 parcelas'
);

select throws_ok(
  $$ select public.create_card_purchase('c0000000-0000-0000-0000-000000000002',
       (select id from public.categories where name = 'Salário'), 'X', '2027-01-09', 5000, 1, null) $$,
  '23514', null, 'recusa categoria de receita em compra'
);

set constraints all immediate;
select throws_ok(
  $$ insert into public.card_purchases (card_id, category_id, description, purchase_date, total_cents, installment_count)
     values ('c0000000-0000-0000-0000-000000000002', (select id from public.categories where name = 'Lazer'),
             'Sem parcelas', '2027-01-09', 5000, 2) $$,
  '23514', null, 'compra sem parcelas que somem o total é recusada'
);
set constraints all deferred;

-- Alterar e cancelar compra em fatura aberta ----------------------------------------

select lives_ok(
  $$ select public.update_card_purchase((select id from ids where name = 'parcelada'),
       'c0000000-0000-0000-0000-000000000002', (select id from public.categories where name = 'Compras'),
       'Geladeira nova', '2027-01-09', 12000, 2, 'nota') $$,
  'alterar valor e parcelas com faturas abertas recria as parcelas'
);
select results_eq(
  $$ select ct.installment_number::int, ct.amount_cents, ct.description
       from public.card_transactions ct
      where ct.purchase_id = (select id from ids where name = 'parcelada') order by 1 $$,
  $$ values (1, 6000::bigint, 'Geladeira nova'), (2, 6000, 'Geladeira nova') $$,
  'parcelas recriadas com o novo valor e a nova descrição'
);

-- Fatura de janeiro do cartão de parcelas fecha em 10/01: hoje é 15/01.
select set_config('test.today', '2027-01-15', true);

select throws_ok(
  $$ select public.update_card_purchase((select id from ids where name = 'parcelada'),
       'c0000000-0000-0000-0000-000000000002', (select id from public.categories where name = 'Compras'),
       'Geladeira nova', '2027-01-09', 15000, 2, 'nota') $$,
  '23514', null, 'com parcela em fatura fechada, o valor não muda (R6)'
);
select lives_ok(
  $$ select public.update_card_purchase((select id from ids where name = 'parcelada'),
       'c0000000-0000-0000-0000-000000000002', (select id from public.categories where name = 'Moradia'),
       'Geladeira da cozinha', '2027-01-09', 12000, 2, null) $$,
  'descrição e categoria mudam mesmo com parcela em fatura fechada'
);
select is(
  (select count(*)::int from public.card_transactions
    where purchase_id = (select id from ids where name = 'parcelada')
      and description = 'Geladeira da cozinha'
      and category_id = (select id from public.categories where name = 'Moradia')),
  2,
  'o novo texto e a categoria chegam a todas as parcelas'
);
select throws_ok(
  $$ update public.card_transactions set amount_cents = 1
      where purchase_id = (select id from ids where name = 'parcelada') and installment_number = 1 $$,
  '23514', null, 'gatilho barra mudar valor de lançamento em fatura fechada'
);
select throws_ok(
  $$ delete from public.card_transactions
      where purchase_id = (select id from ids where name = 'parcelada') and installment_number = 1 $$,
  '23514', null, 'gatilho barra excluir lançamento de fatura fechada'
);
select results_eq(
  $$ select removed, kept from public.cancel_card_purchase((select id from ids where name = 'parcelada')) $$,
  $$ values (1, 1) $$,
  'cancelar remove a parcela da fatura aberta e mantém a da fechada'
);
select is(
  (select status from public.card_purchases where id = (select id from ids where name = 'parcelada')),
  'cancelled',
  'a compra fica cancelada'
);

-- Datas da fatura (P4: só a aberta muda) ------------------------------------------

select throws_ok(
  $$ update public.card_invoices set due_date = '2027-01-25'
      where card_id = 'c0000000-0000-0000-0000-000000000002' and reference_month = '2027-01-01' $$,
  '23514', null, 'fatura fechada não muda de datas'
);
select lives_ok(
  $$ update public.card_invoices set closing_date = '2027-02-12', due_date = '2027-02-22'
      where card_id = 'c0000000-0000-0000-0000-000000000002' and reference_month = '2027-02-01' $$,
  'fatura aberta pode ter as datas corrigidas'
);
select is(
  public.card_reference_month_for('c0000000-0000-0000-0000-000000000002', '2027-02-11'),
  '2027-02-01'::date,
  'compra antes do novo fechamento corrigido entra nessa fatura'
);

-- Exemplo completo de F1 ----------------------------------------------------------
-- Limite 5.000, fechamento 25, vencimento 5. Janeiro: 1.000 em compras.

select set_config('test.today', '2027-01-10', true);
insert into ids
select 'jan', public.create_card_purchase('c0000000-0000-0000-0000-000000000001',
  (select id from public.categories where name = 'Compras'), 'Compras de janeiro', '2027-01-10', 100000, 1, null);

create function pg_temp.inv(month date) returns uuid language sql as $$
  select id from public.card_invoices
   where card_id = 'c0000000-0000-0000-0000-000000000001' and reference_month = month;
$$;
grant execute on function pg_temp.inv(date) to authenticated;

-- 25/01: janeiro fecha.
select set_config('test.today', '2027-01-25', true);
select results_eq(
  $$ select charges_cents, payments_cents, open_cents, status from public.invoice_totals
      where invoice_id = pg_temp.inv('2027-01-01') $$,
  $$ values (100000::bigint, 0::bigint, 100000::bigint, 'closed') $$,
  'F1 25/01: janeiro fechada com 1.000,00 em aberto'
);
select is(
  (select available_cents from public.card_limits where card_id = 'c0000000-0000-0000-0000-000000000001'),
  400000::bigint, 'F1 25/01: limite disponível 4.000,00'
);

-- 05/02: pagamento parcial de 600 ligado a janeiro.
select set_config('test.today', '2027-02-05', true);
select public.ensure_card_invoice('c0000000-0000-0000-0000-000000000001', '2027-02-01');

select throws_ok(
  $$ insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, card_invoice_id)
     values ('c0000000-0000-0000-0000-00000000000a', 'invoice_payment', 100001, 'Pagamento', '2027-02-05', 'paid', '2027-02-05',
             pg_temp.inv('2027-01-01')) $$,
  '23514', null, 'pagamento acima do valor em aberto é recusado'
);
insert into public.transactions (id, account_id, type, amount_cents, description, occurred_on, status, paid_on, card_invoice_id)
values ('c0000000-0000-0000-0000-0000000000f1', 'c0000000-0000-0000-0000-00000000000a', 'invoice_payment', 60000,
        'Pagamento parcial', '2027-02-05', 'paid', '2027-02-05', pg_temp.inv('2027-01-01'));

select results_eq(
  $$ select payments_cents, open_cents, status from public.invoice_totals where invoice_id = pg_temp.inv('2027-01-01') $$,
  $$ values (60000::bigint, 40000::bigint, 'partially_paid') $$,
  'F1 05/02: janeiro parcialmente paga, 400,00 em aberto'
);
select results_eq(
  $$ select previous_balance_cents, charges_cents, total_due_cents, open_cents
       from public.invoice_totals where invoice_id = pg_temp.inv('2027-02-01') $$,
  $$ values (40000::bigint, 0::bigint, 40000::bigint, 40000::bigint) $$,
  'F1 05/02: fevereiro com saldo anterior de 400,00'
);
select is(
  (select available_cents from public.card_limits where card_id = 'c0000000-0000-0000-0000-000000000001'),
  460000::bigint, 'F1 05/02: limite disponível 4.600,00 (limite − lançado + pago; ver D-60)'
);

-- 10/02: compras de 500 (fevereiro).
select set_config('test.today', '2027-02-10', true);
select public.create_card_purchase('c0000000-0000-0000-0000-000000000001',
  (select id from public.categories where name = 'Compras'), 'Compras de fevereiro', '2027-02-10', 50000, 1, null);
select results_eq(
  $$ select it.status, f.previous_balance_cents, f.charges_cents, f.total_due_cents, f.open_cents
       from public.invoice_totals it, public.invoice_totals f
      where it.invoice_id = pg_temp.inv('2027-01-01') and f.invoice_id = pg_temp.inv('2027-02-01') $$,
  $$ values ('overdue', 40000::bigint, 50000::bigint, 90000::bigint, 90000::bigint) $$,
  'F1 10/02: janeiro vencida com saldo; fevereiro deve 900,00'
);
select is(
  (select available_cents from public.card_limits where card_id = 'c0000000-0000-0000-0000-000000000001'),
  410000::bigint, 'F1 10/02: limite disponível 4.100,00'
);

-- 25/02: fevereiro fecha.
select set_config('test.today', '2027-02-25', true);
select is(
  (select status from public.invoice_totals where invoice_id = pg_temp.inv('2027-01-01')),
  'carried', 'F1 25/02: saldo de janeiro levado para fevereiro'
);

-- 05/03: pagamento de 900 ligado a fevereiro.
select set_config('test.today', '2027-03-05', true);
insert into public.transactions (account_id, type, amount_cents, description, occurred_on, status, paid_on, card_invoice_id)
values ('c0000000-0000-0000-0000-00000000000a', 'invoice_payment', 90000, 'Pagamento', '2027-03-05', 'paid', '2027-03-05',
        pg_temp.inv('2027-02-01'));
select results_eq(
  $$ select reference_month, open_cents, status from public.invoice_totals
      where card_id = 'c0000000-0000-0000-0000-000000000001' order by 1 $$,
  $$ values ('2027-01-01'::date, 0::bigint, 'paid'), ('2027-02-01', 0, 'paid') $$,
  'F1 05/03: janeiro e fevereiro quitadas'
);
select is(
  (select available_cents from public.card_limits where card_id = 'c0000000-0000-0000-0000-000000000001'),
  500000::bigint, 'F1 05/03: limite volta a 5.000,00'
);
select results_eq(
  $$ select month, sum(total_cents)::bigint from public.monthly_summary
      where type = 'expense' and month in ('2027-01-01', '2027-02-01')
        and category_id = (select id from public.categories where name = 'Compras')
      group by month order by month $$,
  $$ values ('2027-01-01'::date, 100000::bigint), ('2027-02-01', 50000::bigint) $$,
  'F1: despesa de 1.000 em janeiro e 500 em fevereiro; pagamentos não entram'
);
select is(
  (select balance_cents from public.account_balances where account_id = 'c0000000-0000-0000-0000-00000000000a'),
  850000::bigint,
  'os pagamentos (600 + 900) reduzem o saldo da conta'
);

-- Alterar um pagamento não pode passar do em aberto.
select throws_ok(
  $$ update public.transactions set amount_cents = 60001 where id = 'c0000000-0000-0000-0000-0000000000f1' $$,
  '23514', null, 'alterar pagamento para além do em aberto é recusado'
);

-- Estorno reduz a despesa e o devido.
insert into public.card_transactions (card_id, invoice_id, kind, amount_cents, posted_on, category_id, description)
values ('c0000000-0000-0000-0000-000000000001',
        public.ensure_card_invoice('c0000000-0000-0000-0000-000000000001', '2027-03-01'),
        'refund', 2000, '2027-03-06', (select id from public.categories where name = 'Compras'), 'Estorno');
select is(
  (select previous_balance_cents + charges_cents from public.invoice_totals where invoice_id = pg_temp.inv('2027-03-01')),
  -2000::bigint,
  'estorno após o pagamento vira crédito na fatura (saldo negativo)'
);

-- Cartão arquivado ----------------------------------------------------------------
update public.cards set archived_at = now() where id = 'c0000000-0000-0000-0000-000000000002';
select throws_ok(
  $$ select public.create_card_purchase('c0000000-0000-0000-0000-000000000002',
       (select id from public.categories where name = 'Lazer'), 'X', '2027-03-09', 5000, 1, null) $$,
  '23514', null, 'cartão arquivado não recebe compras'
);

-- Isolamento --------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select is_empty($$ select 1 from public.invoice_totals $$, 'outro usuário não vê faturas alheias');
select is_empty($$ select 1 from public.card_limits $$, 'outro usuário não vê limites alheios');
select throws_ok(
  $$ select public.create_card_purchase('c0000000-0000-0000-0000-000000000001',
       (select id from public.categories where name = 'Compras' limit 1), 'Invasão', '2027-03-09', 5000, 1, null) $$,
  '23503', null, 'outro usuário não lança no cartão alheio'
);

-- Exclusão do usuário apaga tudo, inclusive lançamentos de fatura fechada ----------
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000c1';
select is(
  (select count(*)::int from public.card_transactions where user_id = '00000000-0000-0000-0000-0000000000c1'),
  0, 'excluir o usuário apaga os lançamentos, mesmo de fatura fechada'
);

select * from finish();
rollback;
