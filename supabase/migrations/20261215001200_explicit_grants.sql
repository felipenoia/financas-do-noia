-- Permissões explícitas da API de dados (D-75).
--
-- Desde 30/05/2026 os projetos Supabase novos não concedem mais, de forma
-- automática, acesso às tabelas novas do schema public para os papéis da API
-- (anon, authenticated, service_role). Sem GRANT, o PostgREST responde 42501
-- ("permission denied") mesmo com RLS e políticas corretas. Em 30/10/2026 a
-- mudança passou a valer também para projetos antigos.
-- https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
--
-- Esta migration concede só o necessário ao app, e o mesmo resultado vale em
-- qualquer projeto, com ou sem a concessão automática: primeiro retira tudo de
-- anon e authenticated, depois concede o mínimo. O RLS continua decidindo quais
-- linhas cada usuário enxerga. TRUNCATE, REFERENCES e TRIGGER não são concedidos.

revoke all on
  public.profiles,
  public.accounts,
  public.categories,
  public.transactions,
  public.import_batches,
  public.cards,
  public.card_invoices,
  public.card_purchases,
  public.card_transactions,
  public.financial_goals,
  public.goal_contributions,
  public.account_balances,
  public.monthly_summary,
  public.monthly_account_summary,
  public.card_limits,
  public.invoice_totals,
  public.goal_progress
from public, anon, authenticated;

-- Perfil: criado pelo gatilho de cadastro e apagado em cascata com a conta.
grant select, update on public.profiles to authenticated;

grant select, insert, update, delete on
  public.accounts,
  public.categories,
  public.transactions,
  public.import_batches,
  public.cards,
  public.card_invoices,
  public.card_purchases,
  public.card_transactions,
  public.financial_goals,
  public.goal_contributions
to authenticated;

-- Views de leitura (security_invoker: o RLS das tabelas vale dentro delas).
grant select on
  public.account_balances,
  public.monthly_summary,
  public.monthly_account_summary,
  public.card_limits,
  public.invoice_totals,
  public.goal_progress
to authenticated;

-- service_role: papel administrativo do Supabase (ignora o RLS). O app nunca usa
-- a chave secreta; a concessão segue o padrão recomendado pelo Supabase para
-- ferramentas administrativas e os testes automatizados.
grant select, insert, update, delete on
  public.profiles,
  public.accounts,
  public.categories,
  public.transactions,
  public.import_batches,
  public.cards,
  public.card_invoices,
  public.card_purchases,
  public.card_transactions,
  public.financial_goals,
  public.goal_contributions
to service_role;

grant select on
  public.account_balances,
  public.monthly_summary,
  public.monthly_account_summary,
  public.card_limits,
  public.invoice_totals,
  public.goal_progress
to service_role;
