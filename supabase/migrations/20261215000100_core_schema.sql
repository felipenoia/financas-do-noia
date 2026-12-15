-- Finanças do Noia — Fase 4: estrutura principal do banco.
-- Fonte: planejamento, seções 4 e 6, revisões R1, R2, R4, R5, R6, R8, F1 e F2.
--
-- Convenções:
--   * Dinheiro em centavos (bigint). Valores de movimento sempre positivos.
--   * Datas financeiras em date; auditoria em timestamptz.
--   * Toda tabela privada tem user_id (dono), com cascata só para auth.users.
--   * Referências entre tabelas do app usam FK composta (id, user_id), para o
--     banco recusar vínculo com registro de outro usuário. Sem cascata (F2/R5).
--   * Tipos fechados como text + check, com valores em inglês (decisão T2).
--   * Valores calculados (saldos, totais, progresso) nunca são gravados.

-- ---------------------------------------------------------------------------
-- Permissões padrão de funções: o PostgreSQL dá EXECUTE a todos; aqui não.
-- ---------------------------------------------------------------------------
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

-- Schema privado para funções SECURITY DEFINER: não exposto pela API (R4).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) between 1 and 100),
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- accounts
-- ---------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank_name text check (bank_name is null or char_length(bank_name) between 1 and 100),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  type text not null check (type in ('checking', 'savings', 'wallet', 'investment', 'other')),
  -- Pode ser negativo (conta que começa no cheque especial).
  initial_balance_cents bigint not null default 0,
  initial_balance_date date not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

-- ---------------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  kind text not null check (kind in ('income', 'expense')),
  icon text not null default 'ellipsis' check (icon ~ '^[a-z0-9-]{1,50}$'),
  color text not null default '#A7B4AB' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_default boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index categories_user_kind_name_key
  on public.categories (user_id, kind, lower(name));

-- ---------------------------------------------------------------------------
-- cards
-- ---------------------------------------------------------------------------
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  brand text check (brand is null or char_length(brand) between 1 and 50),
  limit_cents bigint not null check (limit_cents >= 0),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  payment_account_id uuid,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (payment_account_id, user_id) references public.accounts (id, user_id)
);

-- ---------------------------------------------------------------------------
-- card_invoices (totais e situação calculados em view — F1)
-- ---------------------------------------------------------------------------
create table public.card_invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  reference_month date not null check (extract(day from reference_month) = 1),
  closing_date date not null,
  due_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (card_id, reference_month),
  check (closing_date < due_date),
  foreign key (card_id, user_id) references public.cards (id, user_id)
);

-- ---------------------------------------------------------------------------
-- import_batches (histórico de importações; o arquivo não é guardado)
-- ---------------------------------------------------------------------------
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid,
  card_id uuid,
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_type text not null check (file_type in ('ofx', 'csv')),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  period_start date,
  period_end date,
  rows_total integer not null default 0 check (rows_total >= 0),
  rows_imported integer not null default 0 check (rows_imported >= 0),
  rows_skipped integer not null default 0 check (rows_skipped >= 0),
  undone_at timestamptz,
  rows_removed_on_undo integer check (rows_removed_on_undo >= 0),
  rows_kept_on_undo integer check (rows_kept_on_undo >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  -- Destino: exatamente um entre conta e cartão.
  check (num_nonnulls(account_id, card_id) = 1),
  check (period_start is null or period_end is null or period_start <= period_end),
  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (card_id, user_id) references public.cards (id, user_id)
);

-- ---------------------------------------------------------------------------
-- transactions: receitas, despesas, transferências e pagamentos de fatura
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  type text not null check (type in ('income', 'expense', 'transfer', 'invoice_payment')),
  amount_cents bigint not null check (amount_cents > 0),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  -- P3 (aprovada): occurred_on define o mês nos totais e relatórios;
  -- due_on orienta contas a pagar e a receber; paid_on é quando o dinheiro
  -- se moveu e define o saldo da conta.
  occurred_on date not null,
  due_on date,
  status text not null check (status in ('paid', 'pending')),
  paid_on date,
  category_id uuid,
  destination_account_id uuid,
  card_invoice_id uuid,
  notes text check (notes is null or char_length(notes) <= 500),
  import_batch_id uuid,
  external_id text check (external_id is null or char_length(external_id) between 1 and 255),
  dedupe_hash text check (dedupe_hash is null or dedupe_hash ~ '^[0-9a-f]{64}$'),
  user_modified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- paid_on existe exatamente quando a movimentação está paga.
  check ((status = 'paid') = (paid_on is not null)),
  -- Consistência por tipo (R8).
  check (
    case type
      when 'income' then category_id is not null and destination_account_id is null and card_invoice_id is null
      when 'expense' then category_id is not null and destination_account_id is null and card_invoice_id is null
      when 'transfer' then category_id is null and destination_account_id is not null
        and destination_account_id <> account_id and card_invoice_id is null and status = 'paid'
      when 'invoice_payment' then category_id is null and destination_account_id is null
        and card_invoice_id is not null and status = 'paid'
    end
  ),
  foreign key (account_id, user_id) references public.accounts (id, user_id),
  foreign key (destination_account_id, user_id) references public.accounts (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id),
  foreign key (card_invoice_id, user_id) references public.card_invoices (id, user_id),
  foreign key (import_batch_id, user_id) references public.import_batches (id, user_id)
);
create index transactions_user_occurred_on_idx on public.transactions (user_id, occurred_on);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_destination_account_idx on public.transactions (destination_account_id)
  where destination_account_id is not null;
create index transactions_category_idx on public.transactions (category_id) where category_id is not null;
create index transactions_card_invoice_idx on public.transactions (card_invoice_id)
  where card_invoice_id is not null;
create index transactions_import_batch_idx on public.transactions (import_batch_id)
  where import_batch_id is not null;
-- Barra reimportação do mesmo identificador do banco (OFX FITID).
create unique index transactions_account_external_id_key
  on public.transactions (account_id, external_id) where external_id is not null;

-- ---------------------------------------------------------------------------
-- card_purchases: a compra (origem das parcelas; fora dos relatórios — R2)
-- ---------------------------------------------------------------------------
create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  category_id uuid not null,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  purchase_date date not null,
  total_cents bigint not null check (total_cents > 0),
  installment_count smallint not null check (installment_count between 1 and 48),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  cancelled_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 500),
  import_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  foreign key (card_id, user_id) references public.cards (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id),
  foreign key (import_batch_id, user_id) references public.import_batches (id, user_id)
);
create index card_purchases_card_idx on public.card_purchases (card_id);

-- ---------------------------------------------------------------------------
-- card_transactions: única fonte de despesa do cartão (uma linha por parcela)
-- ---------------------------------------------------------------------------
create table public.card_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  invoice_id uuid not null,
  kind text not null check (kind in ('installment', 'refund', 'fee', 'interest', 'adjustment')),
  direction text check (direction in ('debit', 'credit')),
  purchase_id uuid,
  installment_number smallint check (installment_number between 1 and 48),
  amount_cents bigint not null check (amount_cents > 0),
  posted_on date not null,
  category_id uuid,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  notes text check (notes is null or char_length(notes) <= 500),
  external_id text check (external_id is null or char_length(external_id) between 1 and 255),
  dedupe_hash text check (dedupe_hash is null or dedupe_hash ~ '^[0-9a-f]{64}$'),
  import_batch_id uuid,
  user_modified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Parcela: compra e número obrigatórios. Estorno: compra opcional.
  -- Ajuste: direção obrigatória. Número só existe em parcela.
  check (kind <> 'installment' or (purchase_id is not null and installment_number is not null)),
  check (kind = 'installment' or installment_number is null),
  check (kind in ('installment', 'refund') or purchase_id is null),
  check ((kind = 'adjustment') = (direction is not null)),
  foreign key (card_id, user_id) references public.cards (id, user_id),
  foreign key (invoice_id, user_id) references public.card_invoices (id, user_id),
  foreign key (purchase_id, user_id) references public.card_purchases (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id),
  foreign key (import_batch_id, user_id) references public.import_batches (id, user_id)
);
create index card_transactions_user_posted_on_idx on public.card_transactions (user_id, posted_on);
create index card_transactions_invoice_idx on public.card_transactions (invoice_id);
create index card_transactions_purchase_idx on public.card_transactions (purchase_id)
  where purchase_id is not null;
create unique index card_transactions_purchase_installment_key
  on public.card_transactions (purchase_id, installment_number) where purchase_id is not null
  and kind = 'installment';
create unique index card_transactions_card_external_id_key
  on public.card_transactions (card_id, external_id) where external_id is not null;

-- ---------------------------------------------------------------------------
-- financial_goals e goal_contributions (R1, F2)
-- ---------------------------------------------------------------------------
create table public.financial_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  target_cents bigint not null check (target_cents > 0),
  deadline date,
  archived_at timestamptz,
  archived_reason text check (archived_reason in ('completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check ((archived_at is null) = (archived_reason is null))
);

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  kind text not null check (kind in ('deposit', 'withdrawal')),
  amount_cents bigint not null check (amount_cents > 0),
  occurred_on date not null,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.financial_goals (id, user_id)
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id);

-- Índices de user_id: toda política RLS filtra por ele.
create index accounts_user_idx on public.accounts (user_id);
create index categories_user_idx on public.categories (user_id);
create index cards_user_idx on public.cards (user_id);
create index card_invoices_user_idx on public.card_invoices (user_id);
create index import_batches_user_idx on public.import_batches (user_id);
create index card_purchases_user_idx on public.card_purchases (user_id);
create index financial_goals_user_idx on public.financial_goals (user_id);
create index goal_contributions_user_idx on public.goal_contributions (user_id);

-- updated_at em todas as tabelas que têm a coluna.
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'accounts', 'categories', 'cards', 'card_invoices', 'transactions',
    'card_purchases', 'card_transactions', 'financial_goals', 'goal_contributions'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;
