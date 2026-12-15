-- Fase 12: revisão de RLS, funções e permissões, escrita como teste para que
-- qualquer tabela, view ou função nova que fuja das regras quebre o build.
-- Complementa 01_security_rules (RLS ligado, DEFINER, search_path, anon).
begin;
select plan(12);

select is_empty(
  $$ select tablename || ': ' || policyname from pg_policies
      where schemaname = 'public' and roles <> '{authenticated}' $$,
  'toda política vale só para usuários logados (nenhuma para anon ou public)'
);

select is_empty(
  $$ select tablename || ': ' || policyname from pg_policies
      where schemaname = 'public'
        and coalesce(qual, '') || coalesce(with_check, '') not like '%auth.uid()%' $$,
  'toda política compara o dono da linha com auth.uid()'
);

select is_empty(
  $$ select tablename || ': ' || policyname from pg_policies
      where schemaname = 'public' and cmd in ('UPDATE', 'ALL') and with_check is null $$,
  'toda política de alteração tem WITH CHECK (ninguém passa uma linha para outro dono)'
);

select is_empty(
  $$ select tablename || ': ' || policyname from pg_policies
      where schemaname = 'public' and permissive = 'PERMISSIVE'
        and coalesce(qual, '') || coalesce(with_check, '') ~* '(^|[^_])true' $$,
  'nenhuma política libera tudo (using true)'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'profiles'
        and not exists (
          select 1 from pg_attribute a
          where a.attrelid = c.oid and a.attname = 'user_id' and a.attnotnull and not a.attisdropped
        ) $$,
  'toda tabela privada tem user_id obrigatório'
);

select is_empty(
  $$ select c.conrelid::regclass::text from pg_constraint c
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
        and c.confrelid = 'auth.users'::regclass and c.confdeltype <> 'c' $$,
  'o vínculo com o usuário apaga em cascata (exclusão de conta não deixa sobras)'
);

select is_empty(
  $$ select c.conname from pg_constraint c
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
        and c.confrelid <> 'auth.users'::regclass
        and c.conrelid <> 'public.profiles'::regclass
        and not exists (
          select 1 from unnest(c.conkey) k
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k
          where a.attname = 'user_id'
        ) $$,
  'toda referência entre tabelas do app inclui o user_id (não aponta para dados de outro)'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and not coalesce(c.reloptions @> '{security_invoker=true}', false) $$,
  'toda view roda com as permissões de quem consulta (security_invoker)'
);

select is_empty(
  $$ select table_name from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'PUBLIC') $$,
  'anon e PUBLIC não têm privilégio em tabelas nem views'
);

select is_empty(
  $$ select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and (has_function_privilege('anon', p.oid, 'execute')
             or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x where x.grantee = 0)) $$,
  'nenhuma função do app pode ser executada por anon ou PUBLIC'
);

select is_empty(
  $$ select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prorettype = 'trigger'::regtype
        and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'funções de gatilho não podem ser chamadas pela API'
);

select ok(
  not has_schema_privilege('authenticated', 'private', 'usage')
  and not has_schema_privilege('anon', 'private', 'usage'),
  'o esquema private não é acessível pela API'
);

select * from finish();
rollback;
