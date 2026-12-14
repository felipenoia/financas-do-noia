# Status do projeto — Finanças do Noia

Última atualização: 14/12/2026 (entrega da Fase 2).

## Fases

| Fase | Nome                                  | Status                                          |
| ---- | ------------------------------------- | ----------------------------------------------- |
| 1    | Planejamento e arquitetura            | Concluída e aprovada                            |
| 2    | Configuração do projeto               | Entregue, aguardando aprovação (ver pendências) |
| 3    | Identidade visual e layout responsivo | Não iniciada                                    |
| 4    | Banco de dados e autenticação         | Não iniciada                                    |
| 5    | Dashboard                             | Não iniciada                                    |
| 6    | Receitas e despesas                   | Não iniciada                                    |
| 7    | Contas bancárias                      | Não iniciada                                    |
| 8    | Importação OFX e CSV                  | Não iniciada                                    |
| 9    | Relatórios e gráficos                 | Não iniciada                                    |
| 10   | Cartões de crédito                    | Não iniciada                                    |
| 11   | Metas financeiras                     | Não iniciada                                    |
| 12   | Testes de segurança e funcionamento   | Não iniciada                                    |
| 13   | Publicação e configuração de produção | Não iniciada                                    |

## Fase 2 — itens

| Item                                                    | Status                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| Next.js + TypeScript estrito                            | Concluído                                                       |
| Tailwind CSS + shadcn/ui                                | Concluído                                                       |
| ESLint (com regras de F3) + Prettier                    | Concluído                                                       |
| Vitest                                                  | Concluído                                                       |
| Playwright                                              | Concluído                                                       |
| Supabase CLI local                                      | Concluído (verificado com Docker)                               |
| Versões exatas + lock versionado                        | Concluído                                                       |
| `.env.example` e `.gitignore`                           | Concluído                                                       |
| `docs/` (ARQUITETURA, DECISOES, STATUS)                 | Concluído                                                       |
| Repositório GitHub privado                              | Concluído: felipenoia/financas-do-noia, privado, código enviado |
| Varredura de segredos e bloqueio de push no GitHub      | **Pendente** (verificar no GitHub; ver abaixo)                  |
| Verificação das chaves JWT do projeto Supabase na nuvem | **Pendente** (depende de você)                                  |

## Versões instaladas

Ambiente: Node.js 22.23.5, npm 10.9.9, Docker 29.9.3.

| Pacote                   | Versão  | Tipo |
| ------------------------ | ------- | ---- |
| next                     | 16.5.1  | dep  |
| react / react-dom        | 19.3.1  | dep  |
| @base-ui/react           | 1.9.0   | dep  |
| class-variance-authority | 0.7.1   | dep  |
| cn                       | 0.5.2   | dep  |
| lucide-react             | 1.91.0  | dep  |
| shadcn                   | 4.24.1  | dep  |
| tw-animate-css           | 1.4.0   | dep  |
| typescript               | 5.9.3   | dev  |
| tailwindcss              | 4.3.3   | dev  |
| @tailwindcss/turbopack   | 4.3.3   | dev  |
| eslint                   | 10.17.0 | dev  |
| eslint-config-next       | 16.5.1  | dev  |
| eslint-config-prettier   | 10.2.0  | dev  |
| prettier                 | 3.10.3  | dev  |
| vitest                   | 5.1.2   | dev  |
| @playwright/test         | 1.66.0  | dev  |
| supabase (CLI)           | 3.6.0   | dev  |
| @types/node              | 22.20.8 | dev  |
| @types/react             | 19.3.4  | dev  |
| @types/react-dom         | 19.3.0  | dev  |

Supabase local: PostgreSQL 17.12.

## Validações da entrega (14/12/2026)

| Validação                   | Comando                                  | Resultado                                                             |
| --------------------------- | ---------------------------------------- | --------------------------------------------------------------------- |
| Instalação limpa            | `rm -rf node_modules && npm ci`          | OK, 0 vulnerabilidades                                                |
| Tipos                       | `npm run typecheck`                      | OK, 0 erros                                                           |
| Lint                        | `npm run lint`                           | OK, 0 erros e 0 avisos                                                |
| Regras de segurança do lint | arquivo de teste temporário              | OK: `createBrowserClient`, `any` e `dangerouslySetInnerHTML` barrados |
| Formatação                  | `npm run format:check`                   | OK                                                                    |
| Testes unitários            | `npm test`                               | OK, 2 de 2                                                            |
| Build de produção           | `npm run build`                          | OK                                                                    |
| App local                   | `npm run start` + requisição HTTP        | OK: HTTP 200, `lang="pt-BR"`, título "Finanças do Noia"               |
| Testes ponta a ponta        | `npm run test:e2e`                       | OK, 1 de 1 (Chromium)                                                 |
| Supabase local              | `npx supabase start`                     | OK: todos os serviços subiram; Auth respondeu 200                     |
| Assinatura JWT local        | JWKS em `/auth/v1/.well-known/jwks.json` | ES256 (assimétrica)                                                   |

## Pendências que dependem de você

1. Verificar a varredura de segredos no repositório. O ambiente do Claude não tem permissão para alterar configurações do repositório. Pela documentação do GitHub, em repositórios privados de contas pessoais esse recurso faz parte do GitHub Secret Protection, que é pago (planos Team e Enterprise). O bloqueio de push gratuito ("push protection for users") cobre apenas repositórios públicos.
2. Criar o projeto Supabase de desenvolvimento e informar se Project Settings → JWT Keys mostra chaves assimétricas (ECC/RSA) ou apenas a Legacy HS256.

## Pendências técnicas registradas

- Reavaliar `cacheComponents` com páginas autenticadas (Fase 4, D-08).
- Decisões T1, T3 e T4 e pendências P1 a P8 (ver DECISOES.md e o planejamento).
