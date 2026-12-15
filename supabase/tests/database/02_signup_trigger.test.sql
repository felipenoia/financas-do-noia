-- Gatilho de cadastro (R4): perfil + 18 categorias, nome tratado como não confiável.
begin;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'normal@exemplo.test', '{"full_name": "  Maria da Silva  "}'),
  ('00000000-0000-0000-0000-0000000000a2', 'vazio@exemplo.test', '{"full_name": "   "}'),
  ('00000000-0000-0000-0000-0000000000a3', 'sem@exemplo.test', '{}'),
  ('00000000-0000-0000-0000-0000000000a4', 'longo@exemplo.test',
     jsonb_build_object('full_name', repeat('x', 300))),
  ('00000000-0000-0000-0000-0000000000a5', 'especial@exemplo.test',
     '{"full_name": "Robert''); drop table public.profiles; -- <script>"}');

select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'Maria da Silva', 'remove espaços do nome');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'),
  null, 'nome só com espaços vira vazio');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a3'),
  null, 'cadastro sem nome funciona');
select is((select char_length(full_name) from public.profiles where id = '00000000-0000-0000-0000-0000000000a4'),
  100, 'nome longo é cortado em 100 caracteres');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a5'),
  'Robert''); drop table public.profiles; -- <script>', 'caracteres especiais são só texto');
select has_table('public', 'profiles', 'a tabela de perfis continua existindo');

select is((select count(*)::int from public.categories where user_id = '00000000-0000-0000-0000-0000000000a1'),
  18, 'cria 18 categorias iniciais');
select results_eq(
  $$ select kind, count(*)::int from public.categories
      where user_id = '00000000-0000-0000-0000-0000000000a1' group by kind order by kind $$,
  $$ values ('expense', 12), ('income', 6) $$,
  '6 de receita e 12 de despesa (P6)');
select ok(exists (select 1 from public.categories
  where user_id = '00000000-0000-0000-0000-0000000000a1' and name = 'Juros e tarifas' and kind = 'expense'),
  'inclui Juros e tarifas');

select * from finish();
rollback;
