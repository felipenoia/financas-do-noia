-- Regras de segurança estruturais (R4, R8): RLS em tudo, funções DEFINER só
-- na lista aprovada, search_path fixo e nada para o papel anônimo.
begin;
select plan(7);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public'),
  11,
  'existem exatamente as 11 tabelas do planejamento'
);

select is_empty(
  $$ select tablename from pg_tables where schemaname = 'public' and not rowsecurity $$,
  'toda tabela de public tem RLS ativado'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) $$,
  'toda tabela de public tem pelo menos uma política'
);

select results_eq(
  $$ select (n.nspname || '.' || p.proname)::text collate "C" from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef and n.nspname in ('public', 'private') order by 1 $$,
  $$ values ('private.handle_new_user'::text collate "C") $$,
  'a única função SECURITY DEFINER é o gatilho de cadastro (lista aprovada em R4)'
);

select is_empty(
  $$ select n.nspname || '.' || p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private')
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') $$,
  'toda função do app tem search_path fixo'
);

select is_empty(
  $$ select table_name from information_schema.role_table_grants
      where table_schema = 'public' and grantee = 'anon' $$,
  'o papel anônimo não tem privilégio em nenhuma tabela'
);

select ok(
  not has_function_privilege('authenticated', 'private.handle_new_user()', 'execute')
  and not has_function_privilege('anon', 'private.handle_new_user()', 'execute'),
  'ninguém pela API executa o gatilho de cadastro'
);

select * from finish();
rollback;
