-- Fase 7: conta arquivada não recebe movimentações novas.
-- Arquivar uma conta tira ela das listas de escolha, mas o histórico continua
-- valendo. Uma requisição manipulada não pode gravar uma movimentação nova numa
-- conta arquivada, nem mover uma movimentação existente para ela. Editar uma
-- movimentação antiga que já estava nessa conta (descrição, valor, data)
-- continua permitido, assim como excluí-la.

create function public.check_account_active()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.account_id is distinct from old.account_id)
     and exists (
       select 1 from public.accounts
       where id = new.account_id and archived_at is not null
     ) then
    raise exception 'A conta está arquivada'
      using errcode = 'check_violation';
  end if;

  if new.destination_account_id is not null
     and (tg_op = 'INSERT' or new.destination_account_id is distinct from old.destination_account_id)
     and exists (
       select 1 from public.accounts
       where id = new.destination_account_id and archived_at is not null
     ) then
    raise exception 'A conta de destino está arquivada'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;
revoke execute on function public.check_account_active() from public, anon, authenticated;

create trigger check_account_active before insert or update of account_id, destination_account_id
  on public.transactions for each row execute function public.check_account_active();
