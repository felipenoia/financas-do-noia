-- Finanças do Noia — Fase 4: isolamento entre usuários (RLS), gatilho de
-- cadastro e gatilhos de integridade. Fonte: seções 4 e 6, R1, R4, R8.

-- ---------------------------------------------------------------------------
-- RLS em todas as tabelas privadas. Só o papel authenticated tem políticas;
-- anon não acessa nada. auth.uid() vai em subselect para ser avaliado uma vez
-- por consulta (recomendação de desempenho do Supabase).
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles: dono lê" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: dono altera" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Sem insert nem delete pela API: o perfil nasce no gatilho de cadastro e
-- morre junto com o usuário (cascata).

do $$
declare
  t text;
begin
  foreach t in array array[
    'accounts', 'categories', 'cards', 'card_invoices', 'import_batches', 'transactions',
    'card_purchases', 'card_transactions', 'financial_goals', 'goal_contributions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "%1$s: dono lê" on public.%1$I for select to authenticated
         using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "%1$s: dono insere" on public.%1$I for insert to authenticated
         with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "%1$s: dono altera" on public.%1$I for update to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "%1$s: dono exclui" on public.%1$I for delete to authenticated
         using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Defesa extra: o papel anônimo não tem privilégio nenhum nas tabelas do app.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- O histórico de importações não é editado pelo usuário, só pelas funções de
-- importação (Fase 8); o perfil não é criado nem apagado pela API.
revoke insert, delete on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- Gatilho de cadastro (R4): única função SECURITY DEFINER desta fase.
-- Usa só NEW.id, não lê outras linhas, não recebe parâmetros e não é chamável
-- pela API. Cria o perfil e as 18 categorias iniciais (P6, aprovada).
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_name text;
begin
  -- Nome digitado pelo usuário: não confiável. Só texto, sem SQL dinâmico.
  raw_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 100);

  insert into public.profiles (id, full_name)
  values (new.id, nullif(raw_name, ''))
  on conflict (id) do nothing;

  insert into public.categories (user_id, name, kind, icon, color, is_default)
  values
    (new.id, 'Salário',           'income',  'briefcase',      '#6EE7A5', true),
    (new.id, 'Freelance',         'income',  'laptop',         '#6EE7A5', true),
    (new.id, 'Vendas',            'income',  'store',          '#6EE7A5', true),
    (new.id, 'Investimentos',     'income',  'trending-up',    '#6EE7A5', true),
    (new.id, 'Aluguel recebido',  'income',  'key-round',      '#6EE7A5', true),
    (new.id, 'Outras receitas',   'income',  'circle-plus',    '#6EE7A5', true),
    (new.id, 'Moradia',           'expense', 'house',          '#7DD3FC', true),
    (new.id, 'Alimentação',       'expense', 'utensils',       '#FCD34D', true),
    (new.id, 'Transporte',        'expense', 'car',            '#A5B4FC', true),
    (new.id, 'Saúde',             'expense', 'heart-pulse',    '#F9A8D4', true),
    (new.id, 'Educação',          'expense', 'graduation-cap', '#C4B5FD', true),
    (new.id, 'Lazer',             'expense', 'gamepad-2',      '#FDBA74', true),
    (new.id, 'Compras',           'expense', 'shopping-cart',  '#5EEAD4', true),
    (new.id, 'Assinaturas',       'expense', 'repeat',         '#E879F9', true),
    (new.id, 'Contas domésticas', 'expense', 'lightbulb',      '#BEF264', true),
    (new.id, 'Impostos',          'expense', 'landmark',       '#CBD5E1', true),
    (new.id, 'Juros e tarifas',   'expense', 'percent',        '#F18B8B', true),
    (new.id, 'Outros',            'expense', 'ellipsis',       '#A7B4AB', true)
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Categoria do tipo certo (R8): envolve outra tabela, por isso é gatilho.
-- INVOKER: lê a categoria sob o RLS de quem grava.
-- ---------------------------------------------------------------------------
create function public.check_category_kind()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  expected text;
  actual text;
begin
  if new.category_id is null then
    return new;
  end if;

  -- Compras e lançamentos de cartão são sempre despesa. (IF, e não CASE, porque
  -- só transactions tem a coluna type.)
  if tg_table_name = 'transactions' then
    expected := new.type;
  else
    expected := 'expense';
  end if;

  select c.kind into actual from public.categories c where c.id = new.category_id;

  if expected in ('income', 'expense') and actual is distinct from expected then
    raise exception 'Categoria incompatível com o tipo do lançamento'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_category_kind() from public, anon, authenticated;

create trigger check_category_kind before insert or update of category_id, type
  on public.transactions for each row execute function public.check_category_kind();
create trigger check_category_kind before insert or update of category_id
  on public.card_purchases for each row execute function public.check_category_kind();
create trigger check_category_kind before insert or update of category_id
  on public.card_transactions for each row execute function public.check_category_kind();

-- ---------------------------------------------------------------------------
-- Saldo da meta nunca negativo (R1): trava a meta antes de somar, para que
-- duas retiradas simultâneas não passem juntas. Vale para inserir, alterar e
-- excluir.
-- ---------------------------------------------------------------------------
create function public.check_goal_balance()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_goal uuid;
  balance bigint;
begin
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

create constraint trigger check_goal_balance
  after insert or update or delete on public.goal_contributions
  deferrable initially immediate
  for each row execute function public.check_goal_balance();
