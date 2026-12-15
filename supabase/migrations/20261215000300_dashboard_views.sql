-- Fase 5: views de saldo e resumo mensal usadas pelo painel.
--
-- Regras aplicadas:
--   P1: só contam no saldo as movimentações a partir da data do saldo
--       inicial, inclusive o próprio dia.
--   P2: os totais do mês somam pagos e pendentes, com o pendente separado;
--       o saldo da conta só muda com o que foi pago.
--   P3: occurred_on define o mês nos totais; paid_on define o saldo.
--
-- Ambas as views usam security_invoker = true: rodam com as permissões de
-- quem consulta, então o RLS das tabelas vale também aqui dentro.
-- Despesas de cartão (card_transactions) entram no resumo na Fase 10, junto
-- com as regras de fatura (P4 e P5). Pagamento de fatura e transferência
-- nunca entram em receitas ou despesas.

-- ---------------------------------------------------------------------------
-- account_balances: saldo atual de cada conta
-- ---------------------------------------------------------------------------
create view public.account_balances
with (security_invoker = true) as
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.bank_name,
  a.type,
  a.archived_at,
  a.initial_balance_cents,
  a.initial_balance_date,
  (a.initial_balance_cents + coalesce(m.delta_cents, 0))::bigint as balance_cents
from public.accounts a
left join lateral (
  select sum(
    case
      -- Entrada na conta de destino de uma transferência.
      when t.destination_account_id = a.id then t.amount_cents
      when t.type = 'income' then t.amount_cents
      -- Despesa, saída de transferência e pagamento de fatura.
      else -t.amount_cents
    end
  ) as delta_cents
  from public.transactions t
  where (t.account_id = a.id or t.destination_account_id = a.id)
    and t.status = 'paid'
    and t.paid_on >= a.initial_balance_date
) m on true;

comment on view public.account_balances is
  'Saldo de cada conta: saldo inicial mais o que foi pago a partir da data do saldo inicial (P1, P2, P3).';

-- ---------------------------------------------------------------------------
-- monthly_summary: receitas e despesas por mês, categoria e situação
-- ---------------------------------------------------------------------------
create view public.monthly_summary
with (security_invoker = true) as
select
  t.user_id,
  date_trunc('month', t.occurred_on)::date as month,
  t.type,
  t.category_id,
  t.status,
  sum(t.amount_cents)::bigint as total_cents,
  count(*)::integer as transaction_count
from public.transactions t
where t.type in ('income', 'expense')
group by t.user_id, date_trunc('month', t.occurred_on), t.type, t.category_id, t.status;

comment on view public.monthly_summary is
  'Receitas e despesas de conta bancária por mês (occurred_on), categoria e situação (P2, P3).';

-- Views são só leitura e só para usuários logados.
revoke all on public.account_balances, public.monthly_summary from public, anon, authenticated;
grant select on public.account_balances, public.monthly_summary to authenticated;
