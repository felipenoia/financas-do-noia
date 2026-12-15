-- Importação de extrato de cartão (Fase 10): R3 (duplicidade e parcelas já
-- conhecidas), P5 (parcela anterior completa a mesma compra), desfazer (R6)
-- e isolamento.
begin;
select plan(24);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

create or replace function public.app_today() returns date
language sql stable security invoker set search_path = ''
as $$ select current_setting('test.today')::date $$;
select set_config('test.today', '2027-03-20', true);

select ok(
  not has_function_privilege('anon', 'public.confirm_card_import(uuid, date, text, text, text, integer, jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.confirm_card_import(uuid, date, text, text, text, integer, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.mark_card_import_user_modified()', 'execute'),
  'confirm_card_import só para usuários logados; gatilho sem execução direta'
);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'd@exemplo.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'e@exemplo.test');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d1');

insert into public.cards (id, name, limit_cents, closing_day, due_day) values
  ('d0000000-0000-0000-0000-000000000001', 'Cartão importado', 1000000, 10, 20);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids select 'compras', id from public.categories where name = 'Compras';
insert into ids select 'mercado', id from public.categories where name = 'Alimentação';

create function pg_temp.hash(t text) returns text language sql as $$
  select encode(sha256(convert_to(t, 'UTF8')), 'hex')
$$;
grant execute on function pg_temp.hash(text) to authenticated;

-- Extrato da fatura de fevereiro (fechada em 10/02): compra à vista, parcela
-- 03/10 de uma compra desconhecida e um estorno.
insert into ids
select 'lote1', batch_id from public.confirm_card_import(
  'd0000000-0000-0000-0000-000000000001', '2027-02-01', 'fev.ofx', 'ofx', pg_temp.hash('fev'), 4,
  jsonb_build_array(
    jsonb_build_object('action', 'purchase', 'amount_cents', 12000, 'description', 'Mercado Bom',
      'posted_on', '2027-01-15', 'category_id', (select id from ids where name = 'mercado'),
      'external_id', 'F1', 'dedupe_hash', pg_temp.hash('a')),
    jsonb_build_object('action', 'purchase', 'amount_cents', 5000, 'description', 'Loja X',
      'posted_on', '2027-01-20', 'category_id', (select id from ids where name = 'compras'),
      'external_id', 'F2', 'dedupe_hash', pg_temp.hash('b'),
      'installment_number', 3, 'installment_count', 10),
    jsonb_build_object('action', 'refund', 'amount_cents', 2000, 'description', 'Estorno Loja',
      'posted_on', '2027-01-22', 'category_id', (select id from ids where name = 'compras'),
      'external_id', 'F3', 'dedupe_hash', pg_temp.hash('c'))
  )
);
set constraints all immediate;
set constraints all deferred;

select results_eq(
  $$ select rows_total, rows_imported, rows_skipped, period_start, period_end, card_id
       from public.import_batches where id = (select id from ids where name = 'lote1') $$,
  $$ values (4, 3, 1, '2027-01-15'::date, '2027-01-22'::date, 'd0000000-0000-0000-0000-000000000001'::uuid) $$,
  'lote do cartão: 3 gravadas, 1 pulada (a linha de pagamento não enviada)'
);

select results_eq(
  $$ select i.reference_month, count(*)::int
       from public.card_transactions ct join public.card_invoices i on i.id = ct.invoice_id
      where ct.import_batch_id = (select id from ids where name = 'lote1')
      group by i.reference_month order by i.reference_month limit 2 $$,
  $$ values ('2027-02-01'::date, 3), ('2027-03-01'::date, 1) $$,
  'linhas do extrato entram na fatura do extrato; a parcela 4 vai para a fatura seguinte'
);

insert into ids select 'lojax', id from public.card_purchases where description = 'Loja X';

select results_eq(
  $$ select installment_count::int, total_cents, purchase_date
       from public.card_purchases where id = (select id from ids where name = 'lojax') $$,
  $$ values (10, 50000::bigint, '2026-11-20'::date) $$,
  'compra nova a partir da 03/10: total estimado e data da primeira parcela'
);
select results_eq(
  $$ select min(installment_number)::int, max(installment_number)::int, count(*)::int,
            count(external_id)::int
       from public.card_transactions where purchase_id = (select id from ids where name = 'lojax') $$,
  $$ values (3, 10, 8, 1) $$,
  'parcelas 3 a 10 criadas; só a do extrato tem o identificador do banco'
);

select results_eq(
  $$ select charges_cents from public.invoice_totals
      where card_id = 'd0000000-0000-0000-0000-000000000001' and reference_month = '2027-02-01' $$,
  $$ values (15000::bigint) $$,
  'fatura de fevereiro: 120 + 50 − 20 de estorno'
);

-- Mesmo extrato de novo: o FITID barra as linhas (checagem 2).
select throws_ok(
  $$ select * from public.confirm_card_import(
    'd0000000-0000-0000-0000-000000000001', '2027-02-01', 'fev.ofx', 'ofx', pg_temp.hash('fev'), 1,
    jsonb_build_array(jsonb_build_object('action', 'refund', 'amount_cents', 2000,
      'description', 'Estorno Loja', 'posted_on', '2027-01-22',
      'category_id', (select id from ids where name = 'compras'), 'external_id', 'F3',
      'dedupe_hash', pg_temp.hash('c')))) $$,
  '23505', 'Todas as linhas deste extrato já estão no cartão.',
  'reimportar o mesmo extrato não grava nada'
);

-- Março: a 04/10 aparece e é ligada à parcela já criada (checagem 3).
insert into ids
select 'lote2', batch_id from public.confirm_card_import(
  'd0000000-0000-0000-0000-000000000001', '2027-03-01', 'mar.csv', 'csv', pg_temp.hash('mar'), 1,
  jsonb_build_array(
    jsonb_build_object('action', 'purchase', 'amount_cents', 5000, 'description', 'Loja X',
      'posted_on', '2027-02-20', 'category_id', (select id from ids where name = 'compras'),
      'external_id', 'M1', 'dedupe_hash', pg_temp.hash('d'),
      'installment_number', 4, 'installment_count', 10,
      'purchase_id', (select id from ids where name = 'lojax'))
  )
);
select results_eq(
  $$ select created, linked from public.import_batches b
       cross join lateral (select 0 as created, rows_imported as linked) x
      where b.id = (select id from ids where name = 'lote2') $$,
  $$ values (0, 1) $$,
  'a 04/10 não cria nada: só liga'
);
select results_eq(
  $$ select external_id, matched_batch_id = (select id from ids where name = 'lote2')
       from public.card_transactions
      where purchase_id = (select id from ids where name = 'lojax') and installment_number = 4 $$,
  $$ values ('M1'::text, true) $$,
  'parcela 4 ganha o identificador do extrato de março'
);
select is(
  (select count(*)::int from public.card_transactions
    where purchase_id = (select id from ids where name = 'lojax')),
  8, 'continua com 8 parcelas'
);

-- P5: um extrato mais antigo (dezembro) traz a 01/10: completa a mesma compra
-- com as parcelas 1 e 2 e o total passa a ser a soma real.
insert into ids
select 'lote3', batch_id from public.confirm_card_import(
  'd0000000-0000-0000-0000-000000000001', '2026-12-01', 'dez.ofx', 'ofx', pg_temp.hash('dez'), 1,
  jsonb_build_array(
    jsonb_build_object('action', 'purchase', 'amount_cents', 5001, 'description', 'Loja X',
      'posted_on', '2026-11-20', 'category_id', (select id from ids where name = 'compras'),
      'external_id', 'D1', 'dedupe_hash', pg_temp.hash('e'),
      'installment_number', 1, 'installment_count', 10,
      'purchase_id', (select id from ids where name = 'lojax'))
  )
);
set constraints all immediate;
set constraints all deferred;
select results_eq(
  $$ select ct.installment_number::int, i.reference_month, ct.amount_cents
       from public.card_transactions ct join public.card_invoices i on i.id = ct.invoice_id
      where ct.purchase_id = (select id from ids where name = 'lojax') and ct.installment_number <= 3
      order by 1 $$,
  $$ values (1, '2026-12-01'::date, 5001::bigint), (2, '2027-01-01'::date, 5001::bigint),
            (3, '2027-02-01'::date, 5000::bigint) $$,
  'parcelas 1 e 2 completam a compra, nas faturas de dezembro e janeiro'
);
select is(
  (select total_cents from public.card_purchases where id = (select id from ids where name = 'lojax')),
  50002::bigint, 'com a parcela 1 conhecida, o total é a soma das 10 parcelas'
);

-- Compra conhecida só em parte não muda de valor pela edição.
insert into public.card_purchases (id, card_id, category_id, description, purchase_date, total_cents, installment_count)
values ('d0000000-0000-0000-0000-0000000000f1', 'd0000000-0000-0000-0000-000000000001',
        (select id from ids where name = 'compras'), 'Parcial', '2027-03-15', 9000, 3);
insert into public.card_transactions (card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on, category_id, description)
values ('d0000000-0000-0000-0000-000000000001',
        public.ensure_card_invoice('d0000000-0000-0000-0000-000000000001', '2027-04-01'),
        'installment', 'd0000000-0000-0000-0000-0000000000f1', 3, 3000, '2027-03-15',
        (select id from ids where name = 'compras'), 'Parcial');
set constraints all immediate;
select throws_ok(
  $$ insert into public.card_transactions (card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on, category_id, description)
     values ('d0000000-0000-0000-0000-000000000001',
        public.ensure_card_invoice('d0000000-0000-0000-0000-000000000001', '2027-04-01'),
        'installment', 'd0000000-0000-0000-0000-0000000000f1', 1, 3000, '2027-03-15',
        (select id from ids where name = 'compras'), 'Parcial') $$,
  '23514', 'As parcelas não somam o total da compra.',
  'parcelas com buraco (1 e 3) são recusadas'
);
set constraints all deferred;
select throws_ok(
  $$ select public.update_card_purchase('d0000000-0000-0000-0000-0000000000f1',
       'd0000000-0000-0000-0000-000000000001', (select id from ids where name = 'compras'),
       'Parcial', '2027-03-15', 12000, 3, null) $$,
  '23514', 'Compra importada a partir de uma parcela: valor, parcelas e data não mudam.',
  'compra parcial não muda de valor'
);
select lives_ok(
  $$ select public.update_card_purchase('d0000000-0000-0000-0000-0000000000f1',
       'd0000000-0000-0000-0000-000000000001', (select id from ids where name = 'compras'),
       'Parcial renomeada', '2027-03-15', 9000, 3, null) $$,
  'compra parcial muda de descrição'
);

-- Alteração do usuário marca a linha importada.
update public.card_transactions set description = 'Mercado Bom (feira)'
 where external_id = 'F1';
select isnt(
  (select user_modified_at from public.card_transactions where external_id = 'F1'),
  null, 'linha importada alterada fica marcada'
);

-- Desfazer o lote 3 (dezembro): remove as parcelas 1 e 2 da compra.
select results_eq(
  $$ select removed, kept from public.undo_import((select id from ids where name = 'lote3')) $$,
  $$ values (2, 0) $$,
  'desfazer dezembro remove as parcelas que ele completou'
);
set constraints all immediate;
set constraints all deferred;
select is(
  (select min(installment_number)::int from public.card_transactions
    where purchase_id = (select id from ids where name = 'lojax')),
  3, 'a compra volta a começar na parcela 3'
);

-- Desfazer o lote 1 com a compra ligada por março: a compra fica (ligada por
-- outro extrato); a à vista alterada fica; o estorno sai, mesmo em fatura fechada.
select results_eq(
  $$ select removed, kept from public.undo_import((select id from ids where name = 'lote1')) $$,
  $$ values (1, 9) $$,
  'desfazer fevereiro: estorno removido; Loja X (8 parcelas) e a compra alterada ficam'
);
select is(
  (select count(*)::int from public.card_transactions where external_id = 'F3'),
  0, 'estorno da fatura fechada saiu com o desfazer'
);

-- Desfazer março desliga a parcela 4, sem removê-la.
select results_eq(
  $$ select removed, kept from public.undo_import((select id from ids where name = 'lote2')) $$,
  $$ values (0, 0) $$,
  'desfazer março não remove nada'
);
select results_eq(
  $$ select external_id, matched_batch_id from public.card_transactions
      where purchase_id = (select id from ids where name = 'lojax') and installment_number = 4 $$,
  $$ values (null::text, null::uuid) $$,
  'parcela 4 desligada do extrato de março'
);

-- Remover também o que ficou do lote 1 (com nova confirmação na tela).
select is(
  public.remove_kept_import_rows((select id from ids where name = 'lote1')),
  9, 'remover o que ficou apaga a compra parcelada e a à vista'
);
set constraints all immediate;
set constraints all deferred;

-- Isolamento: outro usuário não importa no cartão alheio.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d2');
select throws_ok(
  $$ select * from public.confirm_card_import(
    'd0000000-0000-0000-0000-000000000001', '2027-02-01', 'x.ofx', 'ofx', pg_temp.hash('x'), 1,
    jsonb_build_array(jsonb_build_object('action', 'refund', 'amount_cents', 100,
      'description', 'x', 'posted_on', '2027-01-22', 'category_id', null,
      'external_id', null, 'dedupe_hash', null))) $$,
  'P0002', 'Cartão não encontrado.',
  'outro usuário não importa no cartão alheio'
);

select * from finish();
rollback;
