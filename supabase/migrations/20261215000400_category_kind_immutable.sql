-- Fase 6: o tipo de uma categoria (receita ou despesa) não muda depois de
-- criada. Trocar o tipo deixaria movimentações já gravadas com categoria do
-- tipo errado, burlando o gatilho check_category_kind. A interface não
-- oferece essa troca; o banco garante mesmo com requisição manipulada.

create function public.prevent_category_kind_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'O tipo da categoria não pode ser alterado'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.prevent_category_kind_change() from public, anon, authenticated;

create trigger prevent_category_kind_change before update of kind
  on public.categories for each row execute function public.prevent_category_kind_change();
