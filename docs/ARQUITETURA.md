# Arquitetura — Finanças do Noia

Este arquivo resume a arquitetura aprovada na Fase 1 e registra como ela está materializada no código. O documento completo de planejamento (com revisões R1–R9, F1–F4, pendências P1–P8 e decisões T1–T4) está em:
https://claude.ai/artifact/2m4XrgJs1t6RUdBWvg1kDb

## Visão geral

```
Navegador ──HTTPS──▶ Next.js (Vercel)  ──▶ Supabase (Auth + PostgreSQL com RLS)
                     Server Components        └─ Edge Function delete-account (Fase 4)
                     Server Actions / Route Handlers
```

- O navegador **nunca** fala diretamente com o Supabase. Toda leitura e escrita passa pelo servidor Next.js.
- A sessão fica em cookies HttpOnly, condicionada aos 8 testes de protótipo previstos para o início da Fase 4.
- Verificações comuns usam `getClaims()`. Operações sensíveis usam `getUser()`.
- O isolamento entre usuários é garantido no banco por RLS, nunca só no front-end.
- Valores monetários são guardados como inteiros em centavos (`bigint`).
- A chave secreta do Supabase existe apenas no ambiente da Edge Function `delete-account`. Ela nunca chega ao app Next.js nem ao navegador.

## Variáveis de ambiente

Todas são lidas apenas no servidor. Nenhuma usa o prefixo `NEXT_PUBLIC_`.

| Variável                   | Uso                                       | Secreta? |
| -------------------------- | ----------------------------------------- | -------- |
| `SUPABASE_URL`             | URL da API do projeto Supabase            | Não      |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável (`sb_publishable_...`)   | Não      |
| `SITE_URL`                 | URL pública do app (links de e-mail etc.) | Não      |

O modelo está em `.env.example`. Os valores reais ficam em `.env.local` (ignorado pelo Git) e nas variáveis de ambiente da Vercel.

## Convenção de idioma (decisão T2)

- Rotas, URLs e caminhos de navegação: **português** (ex.: `/receitas`, `/contas`).
- Código-fonte, variáveis, funções, componentes, tabelas e propriedades: **inglês**.
- Textos de interface: português brasileiro.

## Estrutura de pastas

Estado atual (Fase 4):

```
app/
  layout.tsx, page.tsx, not-found.tsx, globals.css
  (public)/            entrar, cadastro, recuperar-senha, redefinir-senha
  (app)/               Área logada (painel, movimentacoes, contas, cartoes,
                       relatorios, metas, importar, configuracoes)
  auth/confirm/        Recebe os links de e-mail (token_hash)
proxy.ts               Renova a sessão e protege as rotas
components/
  layout/              Barra lateral, barra inferior, topo, marca, botão Sair
  shared/              ActionForm, FormField, FormMessage, PageHeader, EmptyState,
                       SectionCard, MoneyText, AuthHeading, ComingSoonPage
  ui/                  shadcn/ui: button, input, label, sheet, skeleton
features/
  auth/                Server Actions, validação (Zod) e mensagens de erro
  profile/             Perfil, troca de senha, sair de todos os aparelhos
lib/
  env.ts               Variáveis de ambiente validadas (server-only)
  supabase/            Cliente de servidor, renovação de sessão, atributos de cookie
  auth/                Rotas públicas/privadas, proteção do parâmetro next
  forms/               Estado padrão dos formulários
  money.ts, utils.ts
types/database.ts      Tipos gerados do banco
supabase/
  config.jsonc         Configuração local (Auth, portas, modelos de e-mail)
  migrations/          SQL versionado
  templates/           E-mails de confirmação e recuperação em português
  tests/database/      Testes pgTAP (RLS, isolamento A x B, gatilhos)
tests/unit/            Vitest
tests/e2e/             Playwright (autenticação, F3, layout)
tests/build/           Teste do server-only (F3, teste 8)
```

Estrutura aprovada no planejamento, criada à medida que cada fase começa: código organizado por funcionalidade em `features/` (transactions, accounts, categories, cards, goals, reports, dashboard, profile, import), rotas em `app/(public)/` e `app/(app)/`, componentes reutilizáveis em `components/shared/`, cliente de servidor em `lib/supabase/server.ts`, utilitários de dinheiro e datas em `lib/`, tipos gerados em `types/database.ts`, e `supabase/migrations/`, `supabase/functions/delete-account/` e `supabase/tests/`.

## Ferramentas de qualidade

| Comando                    | O que faz                                                        |
| -------------------------- | ---------------------------------------------------------------- |
| `npm run dev`              | Servidor de desenvolvimento                                      |
| `npm run build`            | Build de produção                                                |
| `npm run start`            | Sobe o build de produção                                         |
| `npm run typecheck`        | Gera os tipos de rota do Next (`next typegen`) e roda `tsc`      |
| `npm run lint`             | ESLint sem tolerância a avisos                                   |
| `npm run format:check`     | Confere a formatação do Prettier                                 |
| `npm run format`           | Aplica a formatação do Prettier                                  |
| `npm test`                 | Testes unitários (Vitest)                                        |
| `npm run test:e2e`         | Testes ponta a ponta (Playwright; faz build e sobe na 3100)      |
| `npm run check`            | typecheck + lint + format:check + test                           |
| `npm run supabase:*`       | `start`, `stop` e `status` do Supabase local (requer Docker)     |
| `npm run db:reset`         | Recria o banco local aplicando as migrations                     |
| `npm run db:types`         | Gera `types/database.ts` a partir do banco local                 |
| `npm run test:db`          | Testes pgTAP do banco (RLS, isolamento, gatilhos)                |
| `npm run test:build-guard` | Confirma que o build bloqueia o cliente de servidor no navegador |

### Regras de ESLint específicas do projeto

- `@typescript-eslint/no-explicit-any`: erro. Proibido usar `any` para contornar tipagem.
- `react/no-danger`: erro. Proíbe `dangerouslySetInnerHTML` (decisão F3).
- `no-restricted-imports`: proíbe `createBrowserClient` de `@supabase/ssr` (decisão F3: não existe cliente Supabase no navegador).
- `eslint-config-prettier` desliga as regras de estilo que conflitam com o Prettier.

### TypeScript

`strict: true`, `target` ES2022 (D-22), mais `noUncheckedIndexedAccess`, `noImplicitOverride` e `forceConsistentCasingInFileNames`.

## Autenticação (Fase 4)

- Tudo no servidor com `@supabase/ssr`; não existe cliente Supabase no navegador.
- Cookies de sessão com HttpOnly, SameSite=Lax e Secure em HTTPS, forçados em `lib/supabase/cookie-options.ts`.
- `proxy.ts` roda em toda requisição de página: renova a sessão e valida com `getUser()` (D-26). Sem sessão, a área logada leva a `/entrar?next=...`; com sessão, as telas de login levam ao painel.
- Server Actions conferem a sessão de novo: `getClaims()` nas operações comuns e `getUser()` nas sensíveis (troca e redefinição de senha).
- Cadastro com confirmação de e-mail; links com `token_hash` em `/auth/confirm`, que funcionam em outro aparelho.
- Mensagem de login genérica e respostas iguais para e-mail existente ou não (cadastro e recuperação).
- O parâmetro `next` só aceita caminhos internos (sem redirecionamento para outro site).

## Banco de dados (Fase 4)

- 11 tabelas com UUID, `user_id` dono (cascata só para `auth.users`), dinheiro em centavos (`bigint`), FKs compostas `(id, user_id)` e checks por tipo (R8).
- RLS em todas as tabelas, com políticas só para `authenticated`; o papel anônimo não tem privilégio nenhum.
- Única função SECURITY DEFINER: `private.handle_new_user()` (perfil + 18 categorias). Demais funções são INVOKER com `search_path` vazio e EXECUTE revogado.
- Gatilhos de integridade: categoria do tipo certo, saldo de meta não negativo, `updated_at`.
- Views e funções de negócio entram na fase de cada uma (D-27).
- Testes pgTAP (`npm run test:db`): regras estruturais de segurança, gatilho de cadastro, isolamento A x B nas 11 tabelas e integridade.

## Painel (Fase 5)

- Views `account_balances` (saldo de cada conta: inicial + pagos desde a data inicial, transferência nos dois lados) e `monthly_summary` (receitas e despesas por mês, categoria e situação), ambas com `security_invoker = true` e só leitura para `authenticated`.
- `features/dashboard/queries.ts` lê tudo em paralelo com o cliente de servidor; `features/dashboard/summary.ts` faz os cálculos (totais com pendentes separados, variação, série do gráfico, categorias) em funções puras testadas.
- `lib/dates.ts`: mês atual no fuso de São Paulo, aritmética de meses e formatação DD/MM/AAAA, só com `Intl` (D-36).
- O mês vai na URL (`?mes=AAAA-MM`, D-35). A página chama `connection()` antes de ler a data, para nunca ser pré-renderizada.
- Gráfico com o `chart` do shadcn/ui e Recharts, sem `dangerouslySetInnerHTML` (D-37), com tabela equivalente para leitores de tela.
- Testes: pgTAP `05_dashboard_views` (security_invoker, P1, P2, P3, isolamento) e Playwright `dashboard.spec.ts`, que cria dados de teste como o próprio usuário (pelo RLS) em `tests/e2e/support/finances.ts`.

## Receitas e despesas (Fase 6)

- `features/transactions/`: `schemas.ts` (Zod; valor digitado em reais vira centavos sem ponto flutuante, `lib/money.ts`), `actions.ts` (criar, editar, excluir, marcar como paga), `queries.ts` (opções e lista do mês), `filters.ts` (filtros da URL em português) e componentes do formulário, da lista e dos filtros.
- A folha de lançamento rápido (`components/layout/quick-add-sheet.tsx`) carrega contas e categorias ao abrir (D-41) e usa o mesmo formulário da edição.
- `features/categories/` (página `/configuracoes/categorias`) e `features/accounts/` (cadastro mínimo em `/contas` na Fase 6, D-38; completo na Fase 7).
- Toda escrita usa a sessão do usuário: RLS, FKs compostas e os gatilhos `check_category_kind` e `prevent_category_kind_change` impedem dados cruzados ou inconsistentes mesmo com o formulário manipulado (testado em `tests/e2e/transactions.spec.ts`).

## Contas bancárias (Fase 7)

- `features/accounts/`: `schemas.ts` (cadastro e edição com o mesmo esquema), `actions.ts` (salvar, arquivar ou reativar, excluir), `queries.ts` (contas com saldo pela view `account_balances`) e componentes do formulário e das ações.
- Páginas `/contas` (saldo total das ativas, lista com saldo atual, arquivadas à parte, cadastro) e `/contas/[id]` (resumo, ações e extrato do mês, D-48).
- Transferências: `transferSchema` e `saveTransferAction` em `features/transactions/`, formulário `transfer-form.tsx` e `entry-form.tsx` (abas Despesa, Receita e Transferência, D-45). A lista de Movimentações inclui transferências, com filtro `?tipo=transferencia`.
- Gatilho `check_account_active` (migration `20261215000500`): conta arquivada não recebe movimentação nova (D-46). Testes pgTAP em `07_accounts` e Playwright em `accounts.spec.ts`.

## Importação de extratos (Fase 8)

- `features/import/`: `normalize.ts` (valores, datas, codificação e descrições), `parsers/ofx.ts` (OFX 1.x e 2.x), `parsers/csv.ts` (Papa Parse e mapeamento de colunas), `dedupe.ts` (duplicidade certa, provável e possível; sugestão de categoria), `preview.ts` (prévia, só leituras), `actions.ts` (prévia, confirmação, desfazer) e componentes do assistente e do histórico.
- Página `/importar`: assistente em 4 passos (arquivo, colunas, prévia, pronto) e histórico com desfazer.
- Banco (migration `20261215000600`): `confirm_import()`, `undo_import()` e `remove_kept_import_rows()`, todas INVOKER com `search_path` vazio e sem EXECUTE para `anon`; gatilho `mark_import_user_modified`. O índice único `(account_id, external_id)` barra FITID repetido.
- Limite de envio: 4 MB por arquivo e 5.000 movimentações (T3); `bodySizeLimit` das Server Actions em 4,4 MB no `next.config.ts`.
- Testes: unitários em `tests/unit/import-parsers.test.ts` com arquivos fictícios em `tests/fixtures/import/`, pgTAP `08_import` e Playwright `import.spec.ts`.

## Relatórios (Fase 9)

- `features/reports/`: `filters.ts` (filtros e abas na URL, períodos; funções puras), `compare.ts` (comparação por categoria), `queries.ts` (leituras no servidor) e componentes de cada aba.
- Página `/relatorios`: filtros (mês, ano, categoria, conta) e abas Mensal, Por categoria, Evolução e Comparar períodos (D-56).
- Banco (migration `20261215000700`): view `monthly_account_summary` (security_invoker) e função `balance_history()` (INVOKER, `search_path` vazio, sem EXECUTE para `anon`) (D-54, D-55).
- Cálculos sobre as linhas agregadas reaproveitam `features/dashboard/summary.ts`, para os totais serem os mesmos do painel.
- Testes: unitários em `tests/unit/reports.test.ts`, pgTAP `09_reports` e Playwright `reports.spec.ts`.

## Cartões de crédito (Fase 10)

- `features/cards/`: `schemas.ts` (cartão, compra, lançamento, pagamento, datas), `invoices.ts` (situação da fatura e fatura ainda não gravada; funções puras), `queries.ts`, `actions.ts` (cartão), `purchase-actions.ts` (compras, lançamentos, pagamentos, datas) e componentes da fatura.
- Páginas `/cartoes` (lista e cadastro) e `/cartoes/[id]?fatura=AAAA-MM` (limite, fatura do mês, lançamentos e pagamentos). Formulários abrem em folha lateral (`components/shared/sheet-button.tsx`); editar, arquivar e excluir usam `components/shared/record-actions.tsx`, também nas contas.
- Banco (migration `20261215000800`): faturas por cartão e mês (`ensure_card_invoice`, `invoice_default_dates`, `card_reference_month_for`), compras (`create_card_purchase`, `update_card_purchase`, `cancel_card_purchase`, `delete_card_purchase`), gatilhos de fatura fechada, cartão ativo, parcelas e pagamento até o valor em aberto; views `invoice_totals` e `card_limits` (security_invoker). `monthly_summary` e `monthly_account_summary` incluem os lançamentos do cartão no mês da fatura (D-59).
- Importação de fatura (migration `20261215000900`): `confirm_card_import()`, `undo_import()` e `remove_kept_import_rows()` também para cartões, gatilho `mark_card_import_user_modified`; no app, `features/import/card-matching.ts` (regras de R3, funções puras), `card-preview.ts` e `components/card-preview-table.tsx` (D-62, D-63).
- Testes: unitários em `tests/unit/cards.test.ts`, pgTAP `10_cards` e `11_card_import`, Playwright `cards.spec.ts` e `card-import.spec.ts`, com arquivos fictícios em `tests/fixtures/import/`.

## Metas (Fase 11)

- `features/goals/`: `schemas.ts` (meta e aporte/retirada), `progress.ts` (meses restantes, valor mensal, situação; funções puras), `queries.ts`, `actions.ts` e componentes (formulários, barra de progresso, ações).
- Páginas `/metas` (lista, concluídas, arquivadas e cadastro) e `/metas/[id]` (resumo, aportes e retiradas, histórico).
- Banco (migration `20261215001000`): view `goal_progress` (security_invoker) e gatilho `guard_archived_goal`; a checagem de saldo da retirada (`check_goal_balance`) já vinha da Fase 4 (D-65, D-67).
- `use-saved.ts` e `line-sheet.tsx` saíram de `features/cards/components` para `components/shared`, usados por cartões e metas.
- Testes: unitários em `tests/unit/goals.test.ts`, pgTAP `12_goals` e Playwright `goals.spec.ts`.

## Segurança e conta (Fase 12)

- `proxy.ts` gera um nonce por requisição e aplica a CSP de `lib/security/headers.ts`; os cabeçalhos fixos estão no `next.config.ts`. O layout raiz renderiza tudo por requisição para os scripts levarem o nonce (D-70). O Zod é importado de `@/lib/zod` (regra de lint), que desliga o código gerado.
- Exclusão de conta: `supabase/functions/delete-account/index.ts` (Deno, sem dependências, `verify_jwt` ligado em `supabase/config.jsonc`); `features/account/actions.ts` (Server Action) e `delete-request.ts` (chamada com novas tentativas); página pública `/conta-excluida`. Fluxo F4, decisões D-68 e D-69.
- Exportação: `features/account/export.ts` (leitura paginada pelo RLS) e `csv.ts` (planilha protegida contra fórmulas); rota `/configuracoes/exportar/[formato]` (json ou csv) (D-71).
- Testes: pgTAP `13_security_audit` (regras de RLS, políticas, chaves, views, funções e permissões, para qualquer tabela nova) e `14_account_deletion`; Playwright `security-api.spec.ts` (ataques diretos à API com dois usuários), `security-headers.spec.ts` (CSP sem violações em todas as telas), `account.spec.ts` (exportação, exclusão e o teste dedicado de F4) e `accessibility.spec.ts` (axe-core, WCAG 2.1 AA).
- Para a Edge Function rodar no Supabase local, `npx supabase start` sobe o Edge Runtime; depois de mudar `supabase/functions`, a função recarrega sozinha.

## Tema e layout

- Paleta em variáveis CSS no `:root` de `app/globals.css` (D-16). Tema escuro padrão.
- Botões verdes com texto `#101311` (T4).
- Valores financeiros com `MoneyText`: algarismos tabulares, receitas em verde claro e despesas em #F18B8B.
- Layout em três faixas: celular (barra inferior), tablet (barra lateral compacta) e computador (barra lateral completa) (D-19).
- Navegação definida em um único arquivo, `components/layout/nav-items.ts` (P8).
- Animações respeitam `prefers-reduced-motion`.

## Configuração do Next.js

O `next.config.ts` mantém os padrões gerados pelo `create-next-app@16.5.1`:

- `cacheComponents: true` e `partialPrefetching: true`.
- Regra do Turbopack para processar CSS com `@tailwindcss/turbopack`.

Dados do usuário são sempre renderizados por requisição (`connection()` no cliente de servidor, D-28).

## Supabase local

- Configuração em `supabase/config.jsonc` (formato da CLI 3.x).
- Portas: API 54321, banco 54322, Studio 54323, Mailpit 54324.
- `jwt_expiry`: 120 segundos localmente (D-24); 600 na nuvem.
- Assinatura JWT local: a CLI 3.6.0 gera por padrão uma chave **assimétrica ES256** (verificado pelo endpoint JWKS local). `signing_keys_path` não está definido.
- As chaves exibidas por `supabase start` são chaves de demonstração locais e não devem ser usadas fora da máquina de desenvolvimento.
