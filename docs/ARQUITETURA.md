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

Estado atual (Fase 3):

```
app/
  layout.tsx           Raiz: fonte, tema escuro, metadados
  page.tsx             Redireciona para /painel
  not-found.tsx        Página 404 em português
  globals.css          Paleta e tokens do tema
  (app)/               Área logada (proteção por login na Fase 4)
    layout.tsx         Barra lateral, topo e barra inferior
    loading.tsx        Esqueleto de carregamento
    painel/ movimentacoes/ contas/ cartoes/ relatorios/ metas/ importar/ configuracoes/
components/
  layout/              Barra lateral, barra inferior, topo, marca, lista de destinos
  shared/              PageHeader, EmptyState, MoneyText, ComingSoonPage
  ui/                  shadcn/ui: button, sheet, skeleton
lib/                   utils.ts (cn), money.ts (centavos → R$)
supabase/              config.jsonc da Supabase CLI
tests/unit/            Vitest
tests/e2e/             Playwright (inclui layout em 375, 768 e 1440 px)
docs/                  ARQUITETURA, DECISOES e STATUS
.github/workflows/     Varredura de segredos (Gitleaks)
```

Estrutura aprovada no planejamento, criada à medida que cada fase começa: código organizado por funcionalidade em `features/` (transactions, accounts, categories, cards, goals, reports, dashboard, profile, import), rotas em `app/(public)/` e `app/(app)/`, componentes reutilizáveis em `components/shared/`, cliente de servidor em `lib/supabase/server.ts`, utilitários de dinheiro e datas em `lib/`, tipos gerados em `types/database.ts`, e `supabase/migrations/`, `supabase/functions/delete-account/` e `supabase/tests/`.

## Ferramentas de qualidade

| Comando                | O que faz                                                    |
| ---------------------- | ------------------------------------------------------------ |
| `npm run dev`          | Servidor de desenvolvimento                                  |
| `npm run build`        | Build de produção                                            |
| `npm run start`        | Sobe o build de produção                                     |
| `npm run typecheck`    | Gera os tipos de rota do Next (`next typegen`) e roda `tsc`  |
| `npm run lint`         | ESLint sem tolerância a avisos                               |
| `npm run format:check` | Confere a formatação do Prettier                             |
| `npm run format`       | Aplica a formatação do Prettier                              |
| `npm test`             | Testes unitários (Vitest)                                    |
| `npm run test:e2e`     | Testes ponta a ponta (Playwright; faz build e sobe na 3100)  |
| `npm run check`        | typecheck + lint + format:check + test                       |
| `npm run supabase:*`   | `start`, `stop` e `status` do Supabase local (requer Docker) |

### Regras de ESLint específicas do projeto

- `@typescript-eslint/no-explicit-any`: erro. Proibido usar `any` para contornar tipagem.
- `react/no-danger`: erro. Proíbe `dangerouslySetInnerHTML` (decisão F3).
- `no-restricted-imports`: proíbe `createBrowserClient` de `@supabase/ssr` (decisão F3: não existe cliente Supabase no navegador).
- `eslint-config-prettier` desliga as regras de estilo que conflitam com o Prettier.

### TypeScript

`strict: true`, `target` ES2022 (D-22), mais `noUncheckedIndexedAccess`, `noImplicitOverride` e `forceConsistentCasingInFileNames`.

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

O comportamento de cache com páginas autenticadas será reavaliado na Fase 4 (ver DECISOES.md, D-08).

## Supabase local

- Configuração em `supabase/config.jsonc` (formato da CLI 3.x).
- Portas: API 54321, banco 54322, Studio 54323, Mailpit 54324.
- `jwt_expiry`: 3600 segundos.
- Assinatura JWT local: a CLI 3.6.0 gera por padrão uma chave **assimétrica ES256** (verificado pelo endpoint JWKS local). `signing_keys_path` não está definido.
- As chaves exibidas por `supabase start` são chaves de demonstração locais e não devem ser usadas fora da máquina de desenvolvimento.
