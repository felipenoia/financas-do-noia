-- Fase 10: importação de extratos (faturas) de cartão de crédito (R3, P5, R6).
-- Como na importação bancária, a prévia acontece no app e nada é gravado antes
-- da confirmação. confirm_card_import() grava tudo numa transação e repete as
-- checagens de identificador (FITID) e de parcela já conhecida. Todas as
-- funções são INVOKER: o RLS vale dentro delas.

-- ---------------------------------------------------------------------------
-- Lote que ligou uma parcela já existente ao extrato (preencheu o FITID dela).
-- Desfazer esse lote só desliga a parcela; não a remove.
-- ---------------------------------------------------------------------------
alter table public.card_transactions
  add column matched_batch_id uuid,
  add foreign key (matched_batch_id, user_id) references public.import_batches (id, user_id);
create index card_transactions_matched_batch_idx on public.card_transactions (matched_batch_id)
  where matched_batch_id is not null;
create index card_transactions_import_batch_idx on public.card_transactions (import_batch_id)
  where import_batch_id is not null;
create index card_purchases_import_batch_idx on public.card_purchases (import_batch_id)
  where import_batch_id is not null;

-- ---------------------------------------------------------------------------
-- Compra conhecida a partir de uma parcela (P5). O primeiro extrato importado
-- pode trazer "LOJA X 03/10": a compra nasce com as parcelas 3 a 10. As
-- parcelas existentes são sempre uma sequência sem buracos que termina na
-- última; o total só é conferido quando a parcela 1 é conhecida.
-- ---------------------------------------------------------------------------
create or replace function public.check_purchase_installments()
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
  first_number integer;
  last_number integer;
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

  select coalesce(sum(ct.amount_cents), 0), count(*), min(ct.installment_number),
         max(ct.installment_number)
    into installments_total, installments_count, first_number, last_number
    from public.card_transactions ct
   where ct.purchase_id = target and ct.kind = 'installment';

  if installments_count = 0
     or last_number <> purchase.installment_count
     or installments_count <> purchase.installment_count - first_number + 1
     or (first_number = 1 and installments_total <> purchase.total_cents)
     or (first_number > 1 and installments_total > purchase.total_cents) then
    raise exception 'As parcelas não somam o total da compra.' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
revoke execute on function public.check_purchase_installments() from public, anon, authenticated;

-- Compra conhecida só em parte: valor, parcelas e data não mudam pela edição.
create or replace function public.update_card_purchase(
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
  if values_changed and not exists (
    select 1 from public.card_transactions ct
     where ct.purchase_id = p_purchase_id and ct.kind = 'installment' and ct.installment_number = 1
  ) then
    raise exception 'Compra importada a partir de uma parcela: valor, parcelas e data não mudam.'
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

-- ---------------------------------------------------------------------------
-- Lançamento de cartão importado que o usuário altera depois fica marcado
-- (R6: desfazer a importação preserva o que ele mudou).
-- ---------------------------------------------------------------------------
create function public.mark_card_import_user_modified()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.import_batch_id is not null
     and (new.amount_cents, new.description, new.posted_on, new.category_id, new.notes,
          new.invoice_id, new.kind, new.direction)
         is distinct from
         (old.amount_cents, old.description, old.posted_on, old.category_id, old.notes,
          old.invoice_id, old.kind, old.direction) then
    new.user_modified_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.mark_card_import_user_modified() from public, anon, authenticated;

create trigger mark_card_import_user_modified before update on public.card_transactions
  for each row execute function public.mark_card_import_user_modified();

-- ---------------------------------------------------------------------------
-- Fatura fechada: o único jeito de remover um lançamento dela é desfazer a
-- importação que o trouxe (o extrato importado por engano). undo_import marca
-- o lote na transação; nada além das linhas daquele lote passa.
-- ---------------------------------------------------------------------------
create or replace function public.guard_closed_invoice_lines()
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
    if old.import_batch_id is not null
       and old.import_batch_id::text = current_setting('app.undo_import_batch', true) then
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

-- ---------------------------------------------------------------------------
-- confirm_card_import: grava o lote e as linhas escolhidas na prévia.
-- Todas as linhas entram na fatura do extrato (p_invoice_month); as parcelas
-- seguintes de uma compra nova vão para as faturas dos meses seguintes.
-- p_rows: [{ "action": "purchase"|"refund",
--            "amount_cents": 123 (sempre positivo; na parcela, o valor dela),
--            "description": "...", "posted_on": "AAAA-MM-DD", "category_id": uuid,
--            "external_id": "..."|null, "dedupe_hash": "<64 hex>",
--            "installment_number": 3|null, "installment_count": 10|null,
--            "purchase_id": uuid|null  (compra existente escolhida na prévia) }]
-- Devolve o lote e quantas linhas foram gravadas, ligadas e puladas.
-- ---------------------------------------------------------------------------
create function public.confirm_card_import(
  p_card_id uuid,
  p_invoice_month date,
  p_file_name text,
  p_file_type text,
  p_file_sha256 text,
  p_rows_total integer,
  p_rows jsonb
)
returns table (batch_id uuid, created integer, linked integer, skipped integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch_id uuid;
  v_invoice_id uuid;
  v_month date := date_trunc('month', p_invoice_month)::date;
  v_count integer;
  v_created integer := 0;
  v_linked integer := 0;
  v_skipped integer := 0;
  r record;
  v_purchase record;
  v_existing record;
  v_purchase_id uuid;
  v_first integer;
  k integer;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Linhas inválidas' using errcode = 'invalid_parameter_value';
  end if;
  v_count := jsonb_array_length(p_rows);
  if v_count = 0 or v_count > 5000 then
    raise exception 'Informe de 1 a 5.000 linhas' using errcode = 'invalid_parameter_value';
  end if;
  if p_rows_total < v_count then
    raise exception 'Total de linhas inconsistente' using errcode = 'invalid_parameter_value';
  end if;

  -- Trava o cartão: duas abas confirmando o mesmo extrato não gravam em dobro.
  perform 1 from public.cards c where c.id = p_card_id for update;
  if not found then
    raise exception 'Cartão não encontrado.' using errcode = 'P0002';
  end if;

  insert into public.import_batches (card_id, file_name, file_type, file_sha256, rows_total)
  values (p_card_id, p_file_name, p_file_type, p_file_sha256, p_rows_total)
  returning id into v_batch_id;

  v_invoice_id := public.ensure_card_invoice(p_card_id, v_month);

  for r in
    select * from jsonb_to_recordset(p_rows) as x(
      action text, amount_cents bigint, description text, posted_on date, category_id uuid,
      external_id text, dedupe_hash text, installment_number integer, installment_count integer,
      purchase_id uuid
    )
  loop
    if r.action not in ('purchase', 'refund') or r.amount_cents is null or r.amount_cents <= 0
       or r.posted_on is null then
      raise exception 'Linha inválida na importação.' using errcode = 'invalid_parameter_value';
    end if;

    -- Checagem 2 (R3): identificador do banco já gravado neste cartão.
    if r.external_id is not null and exists (
      select 1 from public.card_transactions ct
       where ct.card_id = p_card_id and ct.external_id = r.external_id
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    if r.action = 'refund' then
      insert into public.card_transactions
        (card_id, invoice_id, kind, amount_cents, posted_on, category_id, description,
         external_id, dedupe_hash, import_batch_id)
      values
        (p_card_id, v_invoice_id, 'refund', r.amount_cents, r.posted_on, r.category_id,
         btrim(r.description), r.external_id, r.dedupe_hash, v_batch_id);
      v_created := v_created + 1;
      continue;
    end if;

    -- Compra à vista.
    if r.installment_number is null then
      insert into public.card_purchases
        (card_id, category_id, description, purchase_date, total_cents, installment_count,
         import_batch_id)
      values
        (p_card_id, r.category_id, btrim(r.description), r.posted_on, r.amount_cents, 1, v_batch_id)
      returning id into v_purchase_id;
      insert into public.card_transactions
        (card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on,
         category_id, description, external_id, dedupe_hash, import_batch_id)
      values
        (p_card_id, v_invoice_id, 'installment', v_purchase_id, 1, r.amount_cents, r.posted_on,
         r.category_id, btrim(r.description), r.external_id, r.dedupe_hash, v_batch_id);
      v_created := v_created + 1;
      continue;
    end if;

    if r.installment_count is null or r.installment_count not between 2 and 48
       or r.installment_number not between 1 and r.installment_count then
      raise exception 'Parcela inválida na importação.' using errcode = 'invalid_parameter_value';
    end if;

    -- Checagem 3 (R3): parcela de uma compra que o app já conhece.
    if r.purchase_id is not null then
      select p.* into v_purchase from public.card_purchases p
       where p.id = r.purchase_id and p.card_id = p_card_id and p.status = 'active'
         and p.installment_count = r.installment_count
       for update;
      if not found then
        raise exception 'A compra escolhida para a parcela não foi encontrada.' using errcode = 'P0002';
      end if;

      select ct.id, ct.external_id into v_existing from public.card_transactions ct
       where ct.purchase_id = v_purchase.id and ct.kind = 'installment'
         and ct.installment_number = r.installment_number;
      if found then
        -- Já existe: só liga ao extrato (preenche o identificador, se faltar).
        if v_existing.external_id is null and r.external_id is not null then
          update public.card_transactions
             set external_id = r.external_id, dedupe_hash = r.dedupe_hash,
                 matched_batch_id = v_batch_id
           where id = v_existing.id;
        end if;
        v_linked := v_linked + 1;
        continue;
      end if;

      -- P5: parcela anterior às conhecidas completa a mesma compra, com as
      -- parcelas do meio nas faturas seguintes.
      select min(ct.installment_number) into v_first from public.card_transactions ct
       where ct.purchase_id = v_purchase.id and ct.kind = 'installment';
      if v_first is null or r.installment_number > v_first then
        raise exception 'A parcela não completa a compra escolhida.' using errcode = 'check_violation';
      end if;
      for k in r.installment_number .. v_first - 1 loop
        insert into public.card_transactions
          (card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on,
           category_id, description, external_id, dedupe_hash, import_batch_id)
        values
          (p_card_id,
           public.ensure_card_invoice(p_card_id, (v_month + make_interval(months => k - r.installment_number))::date),
           'installment', v_purchase.id, k, r.amount_cents,
           (r.posted_on + make_interval(months => k - r.installment_number))::date,
           v_purchase.category_id, v_purchase.description,
           case when k = r.installment_number then r.external_id end,
           case when k = r.installment_number then r.dedupe_hash end,
           v_batch_id);
      end loop;
      -- Com a parcela 1 conhecida, o total passa a ser a soma real das parcelas.
      if r.installment_number = 1 then
        update public.card_purchases p
           set total_cents = (select sum(ct.amount_cents) from public.card_transactions ct
                               where ct.purchase_id = p.id and ct.kind = 'installment')
         where p.id = v_purchase.id;
      else
        update public.card_purchases p
           set total_cents = greatest(p.total_cents,
                 (select sum(ct.amount_cents) from public.card_transactions ct
                   where ct.purchase_id = p.id and ct.kind = 'installment'))
         where p.id = v_purchase.id;
      end if;
      v_created := v_created + 1;
      continue;
    end if;

    -- Parcela de compra nova: a compra nasce com as parcelas desta em diante,
    -- e o total estimado é o valor da parcela vezes o número de parcelas.
    insert into public.card_purchases
      (card_id, category_id, description, purchase_date, total_cents, installment_count,
       import_batch_id)
    values
      (p_card_id, r.category_id, btrim(r.description),
       (r.posted_on - make_interval(months => r.installment_number - 1))::date,
       r.amount_cents * r.installment_count, r.installment_count, v_batch_id)
    returning id into v_purchase_id;
    for k in r.installment_number .. r.installment_count loop
      insert into public.card_transactions
        (card_id, invoice_id, kind, purchase_id, installment_number, amount_cents, posted_on,
         category_id, description, external_id, dedupe_hash, import_batch_id)
      values
        (p_card_id,
         public.ensure_card_invoice(p_card_id, (v_month + make_interval(months => k - r.installment_number))::date),
         'installment', v_purchase_id, k, r.amount_cents,
         (r.posted_on + make_interval(months => k - r.installment_number))::date,
         r.category_id, btrim(r.description),
         case when k = r.installment_number then r.external_id end,
         case when k = r.installment_number then r.dedupe_hash end,
         v_batch_id);
    end loop;
    v_created := v_created + 1;
  end loop;

  if v_created + v_linked = 0 then
    raise exception 'Todas as linhas deste extrato já estão no cartão.' using errcode = 'unique_violation';
  end if;

  update public.import_batches b
  set rows_imported = v_created + v_linked,
      rows_skipped = p_rows_total - v_created - v_linked,
      period_start = t.first_day,
      period_end = t.last_day
  from (
    select min(x.posted_on) as first_day, max(x.posted_on) as last_day
    from jsonb_to_recordset(p_rows) as x(posted_on date)
  ) t
  where b.id = v_batch_id;

  return query select v_batch_id, v_created, v_linked, v_skipped;
end;
$$;
revoke execute on function public.confirm_card_import(uuid, date, text, text, text, integer, jsonb)
  from public, anon;
grant execute on function public.confirm_card_import(uuid, date, text, text, text, integer, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- undo_import: agora também desfaz extratos de cartão (R6).
-- Conta: como na Fase 8. Cartão, por compra: as linhas que o lote criou numa
-- compra saem juntas, a menos que alguma tenha sido alterada pelo usuário ou
-- ligada por outro extrato; nesse caso, a compra inteira fica. Estornos saem
-- se não foram alterados. Parcelas apenas ligadas por este lote são desligadas.
-- ---------------------------------------------------------------------------
create or replace function public.undo_import(p_batch_id uuid)
returns table (removed integer, kept integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card_id uuid;
  v_removed integer := 0;
  v_kept integer := 0;
  v_rows integer;
begin
  -- Trava o lote; o RLS só deixa ver os do próprio usuário.
  select b.card_id into v_card_id from public.import_batches b
  where b.id = p_batch_id and b.undone_at is null
  for update;
  if not found then
    raise exception 'Importação não encontrada ou já desfeita' using errcode = 'no_data_found';
  end if;

  if v_card_id is null then
    delete from public.transactions
    where import_batch_id = p_batch_id and user_modified_at is null;
    get diagnostics v_removed = row_count;
    select count(*) into v_kept from public.transactions where import_batch_id = p_batch_id;
  else
    perform set_config('app.undo_import_batch', p_batch_id::text, true);

    -- Parcelas que este lote só ligou: voltam a ficar sem identificador.
    update public.card_transactions
       set external_id = null, dedupe_hash = null, matched_batch_id = null
     where matched_batch_id = p_batch_id;

    -- Compras em que o lote criou parcelas e nenhuma delas foi alterada nem
    -- ligada por outro extrato: as parcelas do lote saem.
    with touched as (
      select distinct ct.purchase_id
        from public.card_transactions ct
       where ct.import_batch_id = p_batch_id and ct.purchase_id is not null
    ),
    removable as (
      select t.purchase_id from touched t
       where not exists (
         select 1 from public.card_transactions ct
          where ct.purchase_id = t.purchase_id and ct.import_batch_id = p_batch_id
            and (ct.user_modified_at is not null or ct.matched_batch_id is not null)
       )
       -- Sem deixar buraco: as parcelas do lote são as primeiras da compra.
       and not exists (
         select 1 from public.card_transactions other
          where other.purchase_id = t.purchase_id and other.kind = 'installment'
            and other.import_batch_id is distinct from p_batch_id
            and other.installment_number < (
              select max(mine.installment_number) from public.card_transactions mine
               where mine.purchase_id = t.purchase_id and mine.import_batch_id = p_batch_id
            )
       )
    )
    delete from public.card_transactions ct
     using removable r
     where ct.purchase_id = r.purchase_id and ct.import_batch_id = p_batch_id
       and ct.kind = 'installment';
    get diagnostics v_rows = row_count;
    v_removed := v_rows;

    -- Compras criadas pelo lote que ficaram sem parcelas. Numa compra
    -- completada (P5), o total fica como estava: sem a parcela 1, só se confere
    -- que as parcelas não passam dele.
    delete from public.card_purchases p
     where p.import_batch_id = p_batch_id
       and not exists (select 1 from public.card_transactions ct where ct.purchase_id = p.id);

    -- Estornos e outros lançamentos do lote que o usuário não alterou.
    delete from public.card_transactions
     where import_batch_id = p_batch_id and kind <> 'installment' and user_modified_at is null;
    get diagnostics v_rows = row_count;
    v_removed := v_removed + v_rows;

    select count(*) into v_kept from public.card_transactions where import_batch_id = p_batch_id;
  end if;

  update public.import_batches
  set undone_at = now(), rows_removed_on_undo = v_removed, rows_kept_on_undo = v_kept
  where id = p_batch_id;

  return query select v_removed, v_kept;
end;
$$;

-- ---------------------------------------------------------------------------
-- remove_kept_import_rows: depois de desfazer, remove também o que ficou
-- (com nova confirmação na tela). No cartão, compras inteiras criadas pelo
-- lote saem com todas as parcelas.
-- ---------------------------------------------------------------------------
create or replace function public.remove_kept_import_rows(p_batch_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card_id uuid;
  v_removed integer;
begin
  select b.card_id into v_card_id from public.import_batches b
  where b.id = p_batch_id and b.undone_at is not null
  for update;
  if not found then
    raise exception 'Desfaça a importação antes' using errcode = 'no_data_found';
  end if;

  if v_card_id is null then
    delete from public.transactions where import_batch_id = p_batch_id;
    get diagnostics v_removed = row_count;
  else
    perform set_config('app.undo_import_batch', p_batch_id::text, true);
    delete from public.card_transactions where import_batch_id = p_batch_id;
    get diagnostics v_removed = row_count;
    delete from public.card_purchases p
     where p.import_batch_id = p_batch_id
       and not exists (select 1 from public.card_transactions ct where ct.purchase_id = p.id);
  end if;

  update public.import_batches
  set rows_removed_on_undo = coalesce(rows_removed_on_undo, 0) + v_removed, rows_kept_on_undo = 0
  where id = p_batch_id;

  return v_removed;
end;
$$;
