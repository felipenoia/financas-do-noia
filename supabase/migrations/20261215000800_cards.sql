-- Fase 10: cartões de crédito (R2, R6, F1, P4).
--
-- Peças:
--   card_purchases     a compra (origem das parcelas; fora dos relatórios)
--   card_transactions  parcelas, estornos, tarifas, juros e ajustes; a única
--                      fonte de despesa do cartão
--   card_invoices      fatura por cartão e mês de referência, com as datas
--   transactions       o pagamento da fatura (tipo invoice_payment)
--
-- P4 (aprovada): datas fixas e editáveis. O dia que não existe no mês vira o
-- último dia do mês; o vencimento é o primeiro dia de vencimento depois do
-- fechamento; sem ajuste de fim de semana ou feriado. As datas da fatura
-- aberta podem ser corrigidas pelo usuário.
--
-- Compra no dia do fechamento ou depois entra na fatura seguinte (D-58).
-- O mês de referência da fatura é o mês do fechamento (exemplo de F1).
--
-- Todas as funções são SECURITY INVOKER com search_path vazio: o RLS vale
-- em cada instrução.

-- ---------------------------------------------------------------------------
-- "Hoje" em São Paulo (fatura fechada, situação da fatura)
-- ---------------------------------------------------------------------------
create function public.app_today()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;
revoke all on function public.app_today() from public, anon;
grant execute on function public.app_today() to authenticated;

-- ---------------------------------------------------------------------------
-- Datas padrão de uma fatura (P4)
-- ---------------------------------------------------------------------------
create function public.invoice_default_dates(
  p_closing_day integer,
  p_due_day integer,
  p_reference_month date
)
returns table (closing_date date, due_date date)
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  month_start date := date_trunc('month', p_reference_month)::date;
  next_start date := (date_trunc('month', p_reference_month) + interval '1 month')::date;
  last_day integer := extract(day from (next_start - 1))::integer;
  next_last_day integer := extract(day from ((next_start + interval '1 month')::date - 1))::integer;
  closing date;
  due date;
begin
  if p_closing_day not between 1 and 31 or p_due_day not between 1 and 31 then
    raise exception 'Dia de fechamento ou vencimento inválido.' using errcode = '22023';
  end if;
  closing := month_start + (least(p_closing_day, last_day) - 1);
  due := month_start + (least(p_due_day, last_day) - 1);
  if due <= closing then
    due := next_start + (least(p_due_day, next_last_day) - 1);
  end if;
  return query select closing, due;
end;
$$;
revoke all on function public.invoice_default_dates(integer, integer, date) from public, anon;
grant execute on function public.invoice_default_dates(integer, integer, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Fatura de um mês de referência, criada com as datas padrão se não existir
-- ---------------------------------------------------------------------------
create function public.ensure_card_invoice(p_card_id uuid, p_reference_month date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  card record;
  invoice_id uuid;
  month_start date := date_trunc('month', p_reference_month)::date;
begin
  select c.closing_day, c.due_day into card from public.cards c where c.id = p_card_id;
  if not found then
    raise exception 'Cartão não encontrado.' using errcode = 'P0002';
  end if;

  insert into public.card_invoices (card_id, reference_month, closing_date, due_date)
  select p_card_id, month_start, d.closing_date, d.due_date
    from public.invoice_default_dates(card.closing_day, card.due_day, month_start) d
  on conflict (card_id, reference_month) do nothing;

  select i.id into invoice_id
    from public.card_invoices i
   where i.card_id = p_card_id and i.reference_month = month_start;
  return invoice_id;
end;
$$;
revoke all on function public.ensure_card_invoice(uuid, date) from public, anon;
grant execute on function public.ensure_card_invoice(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Mês de referência da fatura que recebe um lançamento feito numa data:
-- a primeira fatura (gravada ou padrão) cujo fechamento é depois da data.
-- ---------------------------------------------------------------------------
create function public.card_reference_month_for(p_card_id uuid, p_date date)
returns date
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  card record;
  candidate date;
  closing date;
begin
  select c.closing_day, c.due_day into card from public.cards c where c.id = p_card_id;
  if not found then
    raise exception 'Cartão não encontrado.' using errcode = 'P0002';
  end if;

  for i in -1..2 loop
    candidate := (date_trunc('month', p_date) + make_interval(months => i))::date;
    select coalesce(
      (select inv.closing_date from public.card_invoices inv
        where inv.card_id = p_card_id and inv.reference_month = candidate),
      (select d.closing_date from public.invoice_default_dates(card.closing_day, card.due_day, candidate) d)
    ) into closing;
    if p_date < closing then
      return candidate;
    end if;
  end loop;
  -- Só chega aqui se o usuário adiou muito um fechamento; usa o mês seguinte.
  return (date_trunc('month', p_date) + interval '3 months')::date;
end;
$$;
revoke all on function public.card_reference_month_for(uuid, date) from public, anon;
grant execute on function public.card_reference_month_for(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Fatura fechada: fechamento até hoje (São Paulo)
-- ---------------------------------------------------------------------------
create function public.invoice_is_closed(p_invoice_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    (select i.closing_date <= public.app_today() from public.card_invoices i where i.id = p_invoice_id),
    false
  );
$$;
revoke all on function public.invoice_is_closed(uuid) from public, anon;
grant execute on function public.invoice_is_closed(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Gatilho: lançamento de fatura fechada não muda de valor nem é excluído (R6)
-- ---------------------------------------------------------------------------
create function public.guard_closed_invoice_lines()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- A cascata da exclusão da conta do usuário roda dentro de outro gatilho.
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    if public.invoice_is_closed(old.invoice_id) then
      raise exception 'Lançamento de fatura fechada não pode ser excluído. Registre um estorno ou ajuste.'
        using errcode = 'check_violation';
    end if;
    return old;
  end if;

  if (public.invoice_is_closed(old.invoice_id) or public.invoice_is_closed(new.invoice_id))
    and (new.amount_cents, new.invoice_id, new.card_id, new.kind, new.direction,
         new.purchase_id, new.installment_number, new.posted_on)
        is distinct from
        (old.amount_cents, old.invoice_id, old.card_id, old.kind, old.direction,
         old.purchase_id, old.installment_number, old.posted_on) then
    raise exception 'Lançamento de fatura fechada só muda descrição, categoria e observações.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_closed_invoice_lines() from public, anon, authenticated;

create trigger guard_closed_invoice_lines before update or delete on public.card_transactions
  for each row execute function public.guard_closed_invoice_lines();

-- ---------------------------------------------------------------------------
-- Gatilho: fatura fechada não muda de datas nem de cartão (P4: só a aberta)
-- ---------------------------------------------------------------------------
create function public.guard_invoice_dates()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (new.card_id, new.reference_month) is distinct from (old.card_id, old.reference_month) then
    raise exception 'O cartão e o mês da fatura não mudam.' using errcode = 'check_violation';
  end if;
  if old.closing_date <= public.app_today()
    and (new.closing_date, new.due_date) is distinct from (old.closing_date, old.due_date) then
    raise exception 'Só a fatura aberta pode ter as datas alteradas.' using errcode = 'check_violation';
  end if;
  if new.closing_date is distinct from old.closing_date and new.closing_date <= public.app_today() then
    raise exception 'O novo fechamento precisa ser depois de hoje.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_invoice_dates() from public, anon, authenticated;

create trigger guard_invoice_dates before update on public.card_invoices
  for each row execute function public.guard_invoice_dates();

-- ---------------------------------------------------------------------------
-- Gatilho: novos lançamentos só em cartão ativo
-- ---------------------------------------------------------------------------
create function public.check_card_active()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (select 1 from public.cards c where c.id = new.card_id and c.archived_at is not null) then
    raise exception 'Cartão arquivado não recebe novos lançamentos.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_card_active() from public, anon, authenticated;

create trigger check_card_active before insert or update of card_id on public.card_purchases
  for each row execute function public.check_card_active();
create trigger check_card_active before insert or update of card_id on public.card_transactions
  for each row execute function public.check_card_active();

-- ---------------------------------------------------------------------------
-- Gatilho adiado: as parcelas de uma compra ativa somam o total (R6)
-- ---------------------------------------------------------------------------
create function public.check_purchase_installments()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target uuid;
  purchase record;
  installments_total bigint;
  installments_count integer;
begin
  if tg_table_name = 'card_purchases' then
    target := coalesce(new.id, old.id);
  else
    target := coalesce(new.purchase_id, old.purchase_id);
  end if;
  if target is null then
    return null;
  end if;

  select p.total_cents, p.installment_count, p.status into purchase
    from public.card_purchases p where p.id = target;
  if not found or purchase.status <> 'active' then
    return null;
  end if;

  select coalesce(sum(ct.amount_cents), 0), count(*)
    into installments_total, installments_count
    from public.card_transactions ct
   where ct.purchase_id = target and ct.kind = 'installment';

  if installments_total <> purchase.total_cents or installments_count <> purchase.installment_count then
    raise exception 'As parcelas não somam o total da compra.' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
revoke execute on function public.check_purchase_installments() from public, anon, authenticated;

create constraint trigger check_purchase_installments
  after insert or update on public.card_purchases
  deferrable initially deferred
  for each row execute function public.check_purchase_installments();
create constraint trigger check_purchase_installments
  after insert or update or delete on public.card_transactions
  deferrable initially deferred
  for each row execute function public.check_purchase_installments();

-- ---------------------------------------------------------------------------
-- Parcelas de uma compra, com o resto dos centavos nas primeiras
-- (R$ 100,00 em 3x = 33,34 + 33,33 + 33,33)
-- ---------------------------------------------------------------------------
create function public.create_purchase_installments(p_purchase_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  purchase record;
  first_month date;
  base_cents bigint;
  remainder bigint;
begin
  select p.* into purchase from public.card_purchases p where p.id = p_purchase_id;
  if not found then
    raise exception 'Compra não encontrada.' using errcode = 'P0002';
  end if;

  first_month := public.card_reference_month_for(purchase.card_id, purchase.purchase_date);
  base_cents := purchase.total_cents / purchase.installment_count;
  remainder := purchase.total_cents % purchase.installment_count;

  for n in 1..purchase.installment_count loop
    insert into public.card_transactions
      (card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on,
       category_id, description, notes, import_batch_id)
    values (
      purchase.card_id,
      public.ensure_card_invoice(purchase.card_id, (first_month + make_interval(months => n - 1))::date),
      'installment',
      purchase.id,
      n,
      base_cents + case when n <= remainder then 1 else 0 end,
      (purchase.purchase_date + make_interval(months => n - 1))::date,
      purchase.category_id,
      purchase.description,
      purchase.notes,
      purchase.import_batch_id
    );
  end loop;
end;
$$;
revoke all on function public.create_purchase_installments(uuid) from public, anon;
grant execute on function public.create_purchase_installments(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Criar compra (à vista = 1 parcela)
-- ---------------------------------------------------------------------------
create function public.create_card_purchase(
  p_card_id uuid,
  p_category_id uuid,
  p_description text,
  p_purchase_date date,
  p_total_cents bigint,
  p_installment_count integer,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  purchase_id uuid;
begin
  if p_installment_count is null or p_installment_count not between 1 and 48 then
    raise exception 'Informe de 1 a 48 parcelas.' using errcode = '22023';
  end if;
  if p_total_cents is null or p_total_cents < p_installment_count then
    raise exception 'Valor da compra inválido.' using errcode = '22023';
  end if;

  insert into public.card_purchases
    (card_id, category_id, description, purchase_date, total_cents, installment_count, notes)
  values
    (p_card_id, p_category_id, btrim(p_description), p_purchase_date, p_total_cents,
     p_installment_count, nullif(btrim(p_notes), ''))
  returning id into purchase_id;

  perform public.create_purchase_installments(purchase_id);
  return purchase_id;
end;
$$;
revoke all on function public.create_card_purchase(uuid, uuid, text, date, bigint, integer, text)
  from public, anon;
grant execute on function public.create_card_purchase(uuid, uuid, text, date, bigint, integer, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Alterar compra (R6): texto e categoria sempre; valores só sem parcela em
-- fatura fechada (as parcelas são recriadas nas faturas certas).
-- ---------------------------------------------------------------------------
create function public.update_card_purchase(
  p_purchase_id uuid,
  p_card_id uuid,
  p_category_id uuid,
  p_description text,
  p_purchase_date date,
  p_total_cents bigint,
  p_installment_count integer,
  p_notes text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  purchase record;
  values_changed boolean;
begin
  select p.* into purchase from public.card_purchases p where p.id = p_purchase_id for update;
  if not found then
    raise exception 'Compra não encontrada.' using errcode = 'P0002';
  end if;
  if purchase.status <> 'active' then
    raise exception 'Compra cancelada não pode ser alterada.' using errcode = 'check_violation';
  end if;
  if p_installment_count is null or p_installment_count not between 1 and 48 then
    raise exception 'Informe de 1 a 48 parcelas.' using errcode = '22023';
  end if;
  if p_total_cents is null or p_total_cents < p_installment_count then
    raise exception 'Valor da compra inválido.' using errcode = '22023';
  end if;

  values_changed := (p_card_id, p_purchase_date, p_total_cents, p_installment_count)
    is distinct from (purchase.card_id, purchase.purchase_date, purchase.total_cents, purchase.installment_count);

  if values_changed and exists (
    select 1 from public.card_transactions ct
     where ct.purchase_id = p_purchase_id and public.invoice_is_closed(ct.invoice_id)
  ) then
    raise exception 'Há parcelas em fatura fechada. Cancele as parcelas restantes e registre um estorno ou ajuste.'
      using errcode = 'check_violation';
  end if;

  update public.card_purchases set
    card_id = p_card_id,
    category_id = p_category_id,
    description = btrim(p_description),
    purchase_date = p_purchase_date,
    total_cents = p_total_cents,
    installment_count = p_installment_count,
    notes = nullif(btrim(p_notes), '')
  where id = p_purchase_id;

  if values_changed then
    delete from public.card_transactions
     where purchase_id = p_purchase_id and kind = 'installment';
    perform public.create_purchase_installments(p_purchase_id);
  else
    update public.card_transactions set
      category_id = p_category_id,
      description = btrim(p_description),
      notes = nullif(btrim(p_notes), '')
    where purchase_id = p_purchase_id and kind = 'installment';
  end if;
end;
$$;
revoke all on function public.update_card_purchase(uuid, uuid, uuid, text, date, bigint, integer, text)
  from public, anon;
grant execute on function public.update_card_purchase(uuid, uuid, uuid, text, date, bigint, integer, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Cancelar compra (R2): parcelas em fatura aberta saem; as de fatura fechada
-- ficam, porque já foram cobradas.
-- ---------------------------------------------------------------------------
create function public.cancel_card_purchase(p_purchase_id uuid)
returns table (removed integer, kept integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  removed_count integer;
  kept_count integer;
begin
  perform 1 from public.card_purchases p
   where p.id = p_purchase_id and p.status = 'active' for update;
  if not found then
    raise exception 'Compra não encontrada ou já cancelada.' using errcode = 'P0002';
  end if;

  update public.card_purchases set status = 'cancelled', cancelled_at = now()
   where id = p_purchase_id;

  with gone as (
    delete from public.card_transactions ct
     where ct.purchase_id = p_purchase_id and ct.kind = 'installment'
       and not public.invoice_is_closed(ct.invoice_id)
    returning 1
  )
  select count(*) into removed_count from gone;

  select count(*) into kept_count from public.card_transactions ct
   where ct.purchase_id = p_purchase_id and ct.kind = 'installment';

  return query select removed_count, kept_count;
end;
$$;
revoke all on function public.cancel_card_purchase(uuid) from public, anon;
grant execute on function public.cancel_card_purchase(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Excluir compra lançada por engano: só se nenhuma parcela estiver em
-- fatura fechada (o gatilho de fatura fechada também barra).
-- ---------------------------------------------------------------------------
create function public.delete_card_purchase(p_purchase_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1 from public.card_purchases p where p.id = p_purchase_id for update;
  if not found then
    raise exception 'Compra não encontrada.' using errcode = 'P0002';
  end if;
  -- Estornos ligados à compra perdem só a ligação.
  update public.card_transactions set purchase_id = null
   where purchase_id = p_purchase_id and kind = 'refund';
  delete from public.card_transactions where purchase_id = p_purchase_id and kind = 'installment';
  delete from public.card_purchases where id = p_purchase_id;
end;
$$;
revoke all on function public.delete_card_purchase(uuid) from public, anon;
grant execute on function public.delete_card_purchase(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- invoice_totals (F1): lançamentos, pagamentos, saldo anterior, total devido,
-- em aberto e situação de cada fatura. Nada disso é gravado.
-- ---------------------------------------------------------------------------
create view public.invoice_totals
with (security_invoker = true) as
with charges as (
  select
    ct.invoice_id,
    sum(case
      when ct.kind in ('installment', 'fee', 'interest') then ct.amount_cents
      when ct.kind = 'adjustment' and ct.direction = 'debit' then ct.amount_cents
      else -ct.amount_cents
    end)::bigint as charges_cents
  from public.card_transactions ct
  group by ct.invoice_id
),
payments as (
  select t.card_invoice_id as invoice_id, sum(t.amount_cents)::bigint as payments_cents
  from public.transactions t
  where t.type = 'invoice_payment'
  group by t.card_invoice_id
),
base as (
  select
    i.id, i.user_id, i.card_id, i.reference_month, i.closing_date, i.due_date,
    coalesce(c.charges_cents, 0) as charges_cents,
    coalesce(p.payments_cents, 0) as payments_cents
  from public.card_invoices i
  left join charges c on c.invoice_id = i.id
  left join payments p on p.invoice_id = i.id
),
running as (
  select
    b.*,
    sum(b.charges_cents) over w_upto as charged_upto,
    coalesce(sum(b.payments_cents) over w_before, 0) as paid_before,
    sum(b.payments_cents) over (partition by b.card_id) as paid_all,
    lead(b.closing_date) over (partition by b.card_id order by b.reference_month) as next_closing
  from base b
  window
    w_upto as (partition by b.card_id order by b.reference_month
               rows between unbounded preceding and current row),
    w_before as (partition by b.card_id order by b.reference_month
                 rows between unbounded preceding and 1 preceding)
)
select
  r.id as invoice_id,
  r.user_id,
  r.card_id,
  r.reference_month,
  r.closing_date,
  r.due_date,
  r.charges_cents,
  r.payments_cents,
  (r.charged_upto - r.charges_cents - r.paid_before)::bigint as previous_balance_cents,
  (r.charged_upto - r.paid_before)::bigint as total_due_cents,
  greatest(0, r.charged_upto - r.paid_all)::bigint as open_cents,
  case
    when r.closing_date > public.app_today() then 'open'
    when greatest(0, r.charged_upto - r.paid_all) = 0 then 'paid'
    when r.next_closing is not null and r.next_closing <= public.app_today() then 'carried'
    when public.app_today() > r.due_date then 'overdue'
    when r.payments_cents > 0 then 'partially_paid'
    else 'closed'
  end as status
from running r;

comment on view public.invoice_totals is
  'Totais e situação de cada fatura, calculados (F1): lançamentos, pagamentos, saldo anterior, total devido e em aberto.';

-- ---------------------------------------------------------------------------
-- card_limits (F1): limite disponível = limite − (lançado − pago)
-- ---------------------------------------------------------------------------
create view public.card_limits
with (security_invoker = true) as
select
  c.id as card_id,
  c.user_id,
  c.limit_cents,
  (coalesce(ch.total, 0) - coalesce(pay.total, 0))::bigint as used_cents,
  (c.limit_cents - (coalesce(ch.total, 0) - coalesce(pay.total, 0)))::bigint as available_cents
from public.cards c
left join lateral (
  select sum(it.charges_cents) as total from public.invoice_totals it where it.card_id = c.id
) ch on true
left join lateral (
  select sum(it.payments_cents) as total from public.invoice_totals it where it.card_id = c.id
) pay on true;

comment on view public.card_limits is
  'Limite usado e disponível de cada cartão (F1); pode ficar negativo se o banco permitir.';

revoke all on public.invoice_totals, public.card_limits from public, anon, authenticated;
grant select on public.invoice_totals, public.card_limits to authenticated;

-- ---------------------------------------------------------------------------
-- Gatilho: pagamento de fatura nunca passa do valor em aberto (F1)
-- ---------------------------------------------------------------------------
create function public.check_invoice_payment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_card uuid;
  target_month date;
  charged_upto bigint;
  paid_other bigint;
  open_cents bigint;
begin
  if new.type <> 'invoice_payment' then
    return new;
  end if;

  select i.card_id, i.reference_month into target_card, target_month
    from public.card_invoices i where i.id = new.card_invoice_id;
  if not found then
    raise exception 'Fatura não encontrada.' using errcode = 'P0002';
  end if;
  -- Trava o cartão: dois pagamentos simultâneos não passam juntos.
  perform 1 from public.cards c where c.id = target_card for update;

  -- Em aberto (F1) = lançado até esta fatura − tudo o que já foi pago no
  -- cartão, sem contar este pagamento (na alteração, o valor antigo).
  select coalesce(sum(it.charges_cents), 0) into charged_upto
    from public.invoice_totals it
   where it.card_id = target_card and it.reference_month <= target_month;
  select coalesce(sum(t.amount_cents), 0) into paid_other
    from public.transactions t
    join public.card_invoices i on i.id = t.card_invoice_id
   where i.card_id = target_card and t.type = 'invoice_payment'
     and (tg_op = 'INSERT' or t.id <> old.id);
  open_cents := greatest(0, charged_upto - paid_other);

  if new.amount_cents > coalesce(open_cents, 0) then
    raise exception 'O pagamento é maior que o valor em aberto da fatura.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_invoice_payment() from public, anon, authenticated;

create trigger check_invoice_payment before insert or update of amount_cents, card_invoice_id, type
  on public.transactions for each row execute function public.check_invoice_payment();

-- ---------------------------------------------------------------------------
-- Despesas do cartão nos resumos (R2): contam no mês da fatura, na categoria
-- do lançamento; estorno e ajuste a crédito reduzem. Sempre "pagas" (P2): a
-- dívida aparece nas contas a pagar como fatura, não como despesa pendente.
-- ---------------------------------------------------------------------------
create or replace view public.monthly_summary
with (security_invoker = true) as
select
  t.user_id,
  date_trunc('month', t.occurred_on)::date as month,
  t.type,
  t.category_id,
  t.status,
  sum(t.amount_cents)::bigint as total_cents,
  count(*)::integer as transaction_count
from public.transactions t
where t.type in ('income', 'expense')
group by t.user_id, date_trunc('month', t.occurred_on), t.type, t.category_id, t.status
union all
select
  ct.user_id,
  i.reference_month as month,
  'expense' as type,
  ct.category_id,
  'paid' as status,
  sum(case
    when ct.kind = 'refund' or (ct.kind = 'adjustment' and ct.direction = 'credit') then -ct.amount_cents
    else ct.amount_cents
  end)::bigint as total_cents,
  count(*)::integer as transaction_count
from public.card_transactions ct
join public.card_invoices i on i.id = ct.invoice_id
group by ct.user_id, i.reference_month, ct.category_id;

create or replace view public.monthly_account_summary
with (security_invoker = true) as
select
  t.user_id,
  date_trunc('month', t.occurred_on)::date as month,
  t.type,
  t.account_id,
  t.category_id,
  t.status,
  sum(t.amount_cents)::bigint as total_cents,
  count(*)::integer as transaction_count,
  null::uuid as card_id
from public.transactions t
where t.type in ('income', 'expense')
group by t.user_id, date_trunc('month', t.occurred_on), t.type, t.account_id, t.category_id, t.status
union all
select
  ct.user_id,
  i.reference_month as month,
  'expense' as type,
  null::uuid as account_id,
  ct.category_id,
  'paid' as status,
  sum(case
    when ct.kind = 'refund' or (ct.kind = 'adjustment' and ct.direction = 'credit') then -ct.amount_cents
    else ct.amount_cents
  end)::bigint as total_cents,
  count(*)::integer as transaction_count,
  ct.card_id
from public.card_transactions ct
join public.card_invoices i on i.id = ct.invoice_id
group by ct.user_id, i.reference_month, ct.card_id, ct.category_id;
