-- Fase 13 (D-75): o app depende de GRANT explícito para o papel authenticated,
-- porque os projetos Supabase na nuvem não concedem mais acesso automático às
-- tabelas novas. O ambiente local reproduz isso (auto_expose_new_tables: false).
begin;
select plan(6);

create function pg_temp.grants_of(kind text) returns text language sql as $$
  select string_agg(table_name || ' ' || privs, '; ' order by table_name)
    from (
      select g.table_name::text as table_name,
             string_agg(g.privilege_type::text, ',' order by g.privilege_type::text) as privs
        from information_schema.role_table_grants g
        join pg_class c on c.relname = g.table_name
        join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
       where g.table_schema = 'public' and g.grantee = 'authenticated'
         and c.relkind = kind::"char"
       group by g.table_name
    ) t
$$;

select is(
  pg_temp.grants_of('r'),
  'accounts DELETE,INSERT,SELECT,UPDATE; card_invoices DELETE,INSERT,SELECT,UPDATE; '
  || 'card_purchases DELETE,INSERT,SELECT,UPDATE; card_transactions DELETE,INSERT,SELECT,UPDATE; '
  || 'cards DELETE,INSERT,SELECT,UPDATE; categories DELETE,INSERT,SELECT,UPDATE; '
  || 'financial_goals DELETE,INSERT,SELECT,UPDATE; goal_contributions DELETE,INSERT,SELECT,UPDATE; '
  || 'import_batches DELETE,INSERT,SELECT,UPDATE; profiles SELECT,UPDATE; '
  || 'transactions DELETE,INSERT,SELECT,UPDATE',
  'authenticated tem exatamente o acesso de que o app precisa em cada tabela'
);

select is(
  pg_temp.grants_of('v'),
  'account_balances SELECT; card_limits SELECT; goal_progress SELECT; invoice_totals SELECT; '
  || 'monthly_account_summary SELECT; monthly_summary SELECT',
  'authenticated só lê as views'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v')
        and not has_table_privilege('authenticated', c.oid, 'select') $$,
  'nenhuma tabela ou view do app ficou sem leitura para authenticated'
);

select is_empty(
  $$ select table_name from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'PUBLIC') $$,
  'anon e public não têm nenhum acesso às tabelas e views'
);

select is_empty(
  $$ select table_name || ': ' || privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee = 'authenticated'
        and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER') $$,
  'authenticated não tem TRUNCATE, REFERENCES nem TRIGGER'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v')
        and not has_table_privilege('service_role', c.oid, 'select') $$,
  'service_role (só ferramentas administrativas e testes) lê todas as tabelas e views'
);

select * from finish();
rollback;
