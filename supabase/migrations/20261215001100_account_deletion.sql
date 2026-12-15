-- Fase 12: exclusão de conta (T1, F4).
--
-- O Supabase Auth apaga o usuário em auth.users com o papel
-- supabase_auth_admin, e a cascata de user_id apaga os dados do app. Esse
-- papel não tem acesso às tabelas do app (de propósito), então gatilhos que
-- leem outra tabela ao apagar uma linha falhavam com "permission denied" e a
-- exclusão inteira era desfeita. Na cascata da exclusão de conta não há saldo
-- de meta nem soma de parcelas a conferir: todos os dados do usuário saem
-- juntos. Os dois gatilhos abaixo passam a ignorar exclusões feitas pelo Auth.
-- Para qualquer outro papel (o app usa authenticated) nada muda.

create or replace function public.check_goal_balance()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_goal uuid;
  balance bigint;
begin
  if tg_op = 'DELETE' and current_user = 'supabase_auth_admin' then
    return null;
  end if;
  foreach target_goal in array array_remove(array[
    case when tg_op in ('INSERT', 'UPDATE') then new.goal_id end,
    case when tg_op in ('UPDATE', 'DELETE') then old.goal_id end
  ], null)
  loop
    perform 1 from public.financial_goals g where g.id = target_goal for update;

    select coalesce(sum(case gc.kind when 'deposit' then gc.amount_cents else -gc.amount_cents end), 0)
      into balance
      from public.goal_contributions gc
     where gc.goal_id = target_goal;

    if balance < 0 then
      raise exception 'A retirada é maior que o saldo da meta'
        using errcode = 'check_violation';
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function public.check_goal_balance() from public, anon, authenticated;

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
  if tg_op = 'DELETE' and current_user = 'supabase_auth_admin' then
    return null;
  end if;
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
