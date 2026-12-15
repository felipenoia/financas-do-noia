-- Fase 9: relatórios.
--
-- As agregações dos relatórios acontecem no banco (plano, seção 1):
--   monthly_account_summary: o mesmo resumo de monthly_summary (painel), com a
--     conta a mais no agrupamento, para o filtro por conta. Somando as contas,
--     dá exatamente o resumo do painel (critério de aceite da Fase 9).
--   balance_history(): saldo no fim de cada mês, para a evolução financeira,
--     com as mesmas regras de account_balances (P1, P2, P3).
--
-- Mesmas garantias das views da Fase 5: security_invoker na view e função
-- SECURITY INVOKER, então o RLS das tabelas vale dentro delas. Despesas de
-- cartão entram na Fase 10 (D-33).

-- ---------------------------------------------------------------------------
-- monthly_account_summary
-- ---------------------------------------------------------------------------
create view public.monthly_account_summary
with (security_invoker = true) as
select
  t.user_id,
  date_trunc('month', t.occurred_on)::date as month,
  t.type,
  t.account_id,
  t.category_id,
  t.status,
  sum(t.amount_cents)::bigint as total_cents,
  count(*)::integer as transaction_count
from public.transactions t
where t.type in ('income', 'expense')
group by t.user_id, date_trunc('month', t.occurred_on), t.type, t.account_id, t.category_id, t.status;

comment on view public.monthly_account_summary is
  'Receitas e despesas por mês (occurred_on), conta, categoria e situação. Mesmas regras de monthly_summary (P2, P3).';

revoke all on public.monthly_account_summary from public, anon, authenticated;
grant select on public.monthly_account_summary to authenticated;

-- ---------------------------------------------------------------------------
-- balance_history: saldo no fim de cada mês de um intervalo
-- ---------------------------------------------------------------------------
-- p_first_month e p_last_month: primeiro dia do mês, no máximo 120 meses.
-- Sem p_account_id, soma as contas ativas (o mesmo "saldo total" do painel e
-- da página de contas, D-54). Com p_account_id, só aquela conta, mesmo
-- arquivada. Uma conta só entra a partir do mês da data do saldo inicial.
create function public.balance_history(
  p_first_month date,
  p_last_month date,
  p_account_id uuid default null
)
returns table (month date, balance_cents bigint)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_first_month is null or p_last_month is null
    or p_first_month <> date_trunc('month', p_first_month)::date
    or p_last_month <> date_trunc('month', p_last_month)::date
    or p_last_month < p_first_month
    or p_last_month > (p_first_month + interval '119 months')::date then
    raise exception 'Intervalo de meses inválido.' using errcode = '22023';
  end if;

  return query
  with months as (
    select gs::date as month, (gs + interval '1 month')::date as month_end
    from generate_series(p_first_month, p_last_month, interval '1 month') gs
  ),
  accs as (
    select a.id, a.initial_balance_cents, a.initial_balance_date
    from public.accounts a
    where (p_account_id is null and a.archived_at is null) or a.id = p_account_id
  ),
  moves as (
    select
      t.paid_on,
      case
        when t.destination_account_id = a.id then t.amount_cents
        when t.type = 'income' then t.amount_cents
        else -t.amount_cents
      end as delta_cents
    from accs a
    join public.transactions t
      on (t.account_id = a.id or t.destination_account_id = a.id)
    where t.status = 'paid'
      and t.paid_on >= a.initial_balance_date
  )
  select
    m.month,
    (
      coalesce((select sum(a.initial_balance_cents) from accs a
                 where a.initial_balance_date < m.month_end), 0)
      + coalesce((select sum(mv.delta_cents) from moves mv
                   where mv.paid_on < m.month_end), 0)
    )::bigint
  from months m
  order by m.month;
end;
$$;

comment on function public.balance_history(date, date, uuid) is
  'Saldo no fim de cada mês: saldos iniciais mais o que foi pago até o fim do mês, a partir da data do saldo inicial de cada conta (P1, P2, P3, D-54).';

revoke all on function public.balance_history(date, date, uuid) from public, anon;
grant execute on function public.balance_history(date, date, uuid) to authenticated;
