-- Fase 8: importação de extratos bancários (OFX e CSV).
-- A prévia acontece no app, sem gravar nada. Só na confirmação o lote e as
-- movimentações são gravados, de uma vez, por confirm_import(). Se uma linha
-- falhar, nada é gravado. undo_import() desfaz preservando o que o usuário
-- alterou depois (R6). Todas as funções são INVOKER: o RLS vale dentro delas.

-- ---------------------------------------------------------------------------
-- Marca como "alterada pelo usuário" a movimentação importada que muda depois.
-- ---------------------------------------------------------------------------
create function public.mark_import_user_modified()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.import_batch_id is not null
     and (new.type, new.amount_cents, new.description, new.occurred_on, new.due_on, new.status,
          new.paid_on, new.category_id, new.account_id, new.destination_account_id, new.notes)
         is distinct from
         (old.type, old.amount_cents, old.description, old.occurred_on, old.due_on, old.status,
          old.paid_on, old.category_id, old.account_id, old.destination_account_id, old.notes) then
    new.user_modified_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.mark_import_user_modified() from public, anon, authenticated;

create trigger mark_import_user_modified before update on public.transactions
  for each row execute function public.mark_import_user_modified();

-- ---------------------------------------------------------------------------
-- confirm_import: grava o lote e as movimentações numa única transação.
-- p_rows: [{ "type": "income"|"expense", "amount_cents": 123, "description": "...",
--            "occurred_on": "AAAA-MM-DD", "category_id": uuid, "external_id": "..."|null,
--            "dedupe_hash": "<64 hex>" }]
-- ---------------------------------------------------------------------------
create function public.confirm_import(
  p_account_id uuid,
  p_file_name text,
  p_file_type text,
  p_file_sha256 text,
  p_rows_total integer,
  p_rows jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch_id uuid;
  v_count integer;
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

  insert into public.import_batches (account_id, file_name, file_type, file_sha256, rows_total, rows_imported, rows_skipped)
  values (p_account_id, p_file_name, p_file_type, p_file_sha256, p_rows_total, v_count, p_rows_total - v_count)
  returning id into v_batch_id;

  -- RLS, FKs compostas e gatilhos (categoria do tipo certo, conta ativa) valem
  -- aqui como em qualquer gravação; o índice único de external_id barra FITID repetido.
  insert into public.transactions (
    account_id, type, amount_cents, description, occurred_on, status, paid_on,
    category_id, external_id, dedupe_hash, import_batch_id
  )
  select
    p_account_id, r.type, r.amount_cents, r.description, r.occurred_on, 'paid', r.occurred_on,
    r.category_id, r.external_id, r.dedupe_hash, v_batch_id
  from jsonb_to_recordset(p_rows) as r(
    type text, amount_cents bigint, description text, occurred_on date,
    category_id uuid, external_id text, dedupe_hash text
  );

  update public.import_batches b
  set period_start = t.first_day, period_end = t.last_day
  from (
    select min(occurred_on) as first_day, max(occurred_on) as last_day
    from public.transactions where import_batch_id = v_batch_id
  ) t
  where b.id = v_batch_id;

  return v_batch_id;
end;
$$;
revoke execute on function public.confirm_import(uuid, text, text, text, integer, jsonb) from public, anon;
grant execute on function public.confirm_import(uuid, text, text, text, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- undo_import: remove as linhas do lote que o usuário não alterou e mantém as
-- alteradas (ligadas ao lote, para poderem ser removidas depois, se ele quiser).
-- ---------------------------------------------------------------------------
create function public.undo_import(p_batch_id uuid)
returns table (removed integer, kept integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_removed integer;
  v_kept integer;
begin
  -- Trava o lote; o RLS só deixa ver os do próprio usuário.
  perform 1 from public.import_batches
  where id = p_batch_id and undone_at is null
  for update;
  if not found then
    raise exception 'Importação não encontrada ou já desfeita' using errcode = 'no_data_found';
  end if;

  delete from public.transactions
  where import_batch_id = p_batch_id and user_modified_at is null;
  get diagnostics v_removed = row_count;

  select count(*) into v_kept from public.transactions where import_batch_id = p_batch_id;

  update public.import_batches
  set undone_at = now(), rows_removed_on_undo = v_removed, rows_kept_on_undo = v_kept
  where id = p_batch_id;

  return query select v_removed, v_kept;
end;
$$;
revoke execute on function public.undo_import(uuid) from public, anon;
grant execute on function public.undo_import(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- remove_kept_import_rows: depois de desfazer, remove também as linhas que
-- tinham sido mantidas por terem sido alteradas (com nova confirmação na tela).
-- ---------------------------------------------------------------------------
create function public.remove_kept_import_rows(p_batch_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_removed integer;
begin
  perform 1 from public.import_batches
  where id = p_batch_id and undone_at is not null
  for update;
  if not found then
    raise exception 'Desfaça a importação antes' using errcode = 'no_data_found';
  end if;

  delete from public.transactions where import_batch_id = p_batch_id;
  get diagnostics v_removed = row_count;

  update public.import_batches
  set rows_removed_on_undo = coalesce(rows_removed_on_undo, 0) + v_removed, rows_kept_on_undo = 0
  where id = p_batch_id;

  return v_removed;
end;
$$;
revoke execute on function public.remove_kept_import_rows(uuid) from public, anon;
grant execute on function public.remove_kept_import_rows(uuid) to authenticated;
