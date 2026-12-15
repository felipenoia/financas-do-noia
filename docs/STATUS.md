# Status do projeto — Finanças do Noia

Última atualização: 15/12/2026 (Fase 13 concluída, em revisão).

## Fases

| Fase | Nome                                  | Status                |
| ---- | ------------------------------------- | --------------------- |
| 1    | Planejamento e arquitetura            | Concluída e aprovada  |
| 2    | Configuração do projeto               | Concluída e aprovada  |
| 3    | Identidade visual e layout responsivo | Concluída e aprovada  |
| 4    | Banco de dados e autenticação         | Concluída e aprovada  |
| 5    | Dashboard                             | Concluída e aprovada  |
| 6    | Receitas e despesas                   | Concluída e aprovada  |
| 7    | Contas bancárias                      | Concluída e aprovada  |
| 8    | Importação OFX e CSV                  | Concluída e aprovada  |
| 9    | Relatórios e gráficos                 | Concluída e aprovada  |
| 10   | Cartões de crédito                    | Concluída e aprovada  |
| 11   | Metas financeiras                     | Concluída e aprovada  |
| 12   | Testes de segurança e funcionamento   | Concluída e aprovada  |
| 13   | Publicação e configuração de produção | Concluída, em revisão |

## Fase 13 — itens

| Item                                                                                           | Status                                                                   |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Definir o projeto Supabase de produção (P9: o projeto atual)                                   | Concluído                                                                |
| Definir o endereço do app (P10: endereço gratuito .vercel.app)                                 | Concluído                                                                |
| Definir o envio de e-mails do Auth (P11: padrão do Supabase durante a validação)               | Concluído                                                                |
| Aplicar as migrations e publicar a Edge Function `delete-account` (Verify JWT ligado)          | Concluído (workflow D-73)                                                |
| Aceitar o link do modelo de e-mail padrão do Supabase (D-74)                                   | Concluído                                                                |
| Corrigir o erro do painel em produção: permissões explícitas da API (D-75)                     | Concluído                                                                |
| Configurar o Auth na nuvem: URLs, token de 600 s, senha mínima, confirmação, modelos de e-mail | Concluído (modelos de e-mail adiados, P11/D-74)                          |
| Revogar a chave legada HS256                                                                   | Concluído (chaves legadas anon/service_role desativadas)                 |
| Publicar na Vercel com as variáveis de ambiente (sem `NEXT_PUBLIC_`)                           | Concluído (https://financas-do-noia.vercel.app)                          |
| Verificação em produção: cadastro, login, painel, cabeçalhos e exclusão                        | Concluído (isolamento entre 2 usuários fica para depois do SMTP próprio) |

### Validações da Fase 13 (15/12/2026)

| Validação                                             | Resultado                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------ |
| Workflow "Publicar no Supabase", modo aplicar         | OK: 11 migrations e depois a 12ª (D-75), função publicada, 401 sem login |
| Páginas públicas em produção                          | OK: 200, privadas levam ao login, sem bloqueio de CSP                    |
| Cabeçalhos em produção                                | OK: CSP com nonce, HSTS, X-Frame-Options DENY, nosniff                   |
| Cadastro e confirmação por e-mail (link padrão, D-74) | OK, testado pelo responsável                                             |
| Painel após login (permissões D-75)                   | OK, testado pelo responsável                                             |
| Login após revogar a HS256                            | OK, testado pelo responsável                                             |
| Função de exclusão com senha errada                   | OK: "Senha incorreta. Nada foi apagado."                                 |
| Testes locais com o banco igual à nuvem               | pgTAP 236/236, unitários 180/180, Playwright 114/114                     |

Observação (pesquisa de 15/12/2026): o servidor de e-mail padrão do Supabase só entrega para membros da equipe do projeto, com limite de 2 mensagens por hora, e não é indicado para produção ([documentação](https://supabase.com/docs/guides/auth/auth-smtp)). Para que qualquer pessoa consiga confirmar o cadastro e recuperar a senha, a produção precisa de um provedor de SMTP próprio.

## Fase 12 — itens

| Item                                                                                  | Status    |
| ------------------------------------------------------------------------------------- | --------- |
| Ataques diretos à API REST com dois usuários: ler, alterar, excluir, gravar e apontar | Concluído |
| Funções do banco chamadas com ids de outro usuário; token adulterado; API de admin    | Concluído |
| Revisão de RLS, funções e permissões como teste (pgTAP) e Security Advisor local      | Concluído |
| CSP com nonce e cabeçalhos de segurança (D-70)                                        | Concluído |
| Exclusão de conta pela Edge Function `delete-account` (T1, F4, D-68)                  | Concluído |
| Correção: exclusão falhava com metas ou compras parceladas (D-69)                     | Concluído |
| Exportação dos dados: JSON completo e CSV de movimentações (P7, D-71)                 | Concluído |
| Acessibilidade WCAG 2.1 AA em todas as telas, computador e celular (D-72)             | Concluído |

### Validações da Fase 12 (15/12/2026)

| Validação                         | Resultado                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos (a Edge Function incluída)                             |
| Testes unitários (Vitest)         | OK, 180 de 180 (13 novos)                                                     |
| Testes do banco (pgTAP)           | OK, 230 de 230 (20 novos)                                                     |
| Testes ponta a ponta (Playwright) | OK, 109 de 109 (19 novos)                                                     |
| Security Advisor (local)          | 0 alertas de segurança                                                        |
| Teste do build com server-only    | OK, build bloqueado como esperado                                             |
| Build de produção                 | OK                                                                            |
| Dependências                      | 0 vulnerabilidades; nova só em desenvolvimento: `@axe-core/playwright` 4.14.1 |

## Fase 11 — itens

| Item                                                                         | Status    |
| ---------------------------------------------------------------------------- | --------- |
| Criar, editar e excluir metas: nome, valor desejado e data limite (opcional) | Concluído |
| Aportes e retiradas, com data e observação; editar e excluir                 | Concluído |
| Valor acumulado e progresso percentual calculados no banco (D-65)            | Concluído |
| Quanto falta e quanto guardar por mês até a data limite (D-66)               | Concluído |
| Situação: no prazo, atrasada, atingida, sem data limite                      | Concluído |
| Concluir meta atingida, arquivar e reativar (D-67)                           | Concluído |
| Meta arquivada não recebe aportes, retiradas nem alterações (D-67)           | Concluído |
| Retirada maior que o saldo da meta bloqueada no banco                        | Concluído |
| Excluir só meta sem histórico; com histórico, arquivar (F2)                  | Concluído |

### Validações da Fase 11 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 167 de 167 (7 novos)          |
| Testes do banco (pgTAP)           | OK, 210 de 210 (13 novos)         |
| Testes ponta a ponta (Playwright) | OK, 90 de 90 (6 novos)            |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |
| Dependências                      | 0 vulnerabilidades, nenhuma nova  |

## Fase 10 — itens

| Item                                                                            | Status    |
| ------------------------------------------------------------------------------- | --------- |
| Cadastro de cartões: limite, fechamento, vencimento, conta que paga; arquivar   | Concluído |
| Compras à vista e parceladas (até 48x, centavos nas primeiras parcelas)         | Concluído |
| Faturas por mês, com datas padrão e correção da fatura aberta (P4, D-58)        | Concluído |
| Fatura fechada: valores travados no banco, correções por estorno ou ajuste (R6) | Concluído |
| Estorno, tarifa, juros e ajustes                                                | Concluído |
| Limite usado e disponível                                                       | Concluído |
| Pagamento de fatura pela conta, sem contar a despesa duas vezes (R2, D-59)      | Concluído |
| Pagamentos de fatura em Movimentações e no extrato da conta                     | Concluído |
| Despesas do cartão no painel e nos relatórios (D-59)                            | Concluído |
| Faturas em aberto em "Contas a pagar" (D-61)                                    | Concluído |
| Importação de fatura OFX/CSV com prévia, duplicidades e parcelas (R3, P5, D-62) | Concluído |
| Desfazer importação de fatura (D-63)                                            | Concluído |
| Ligar a linha "PAGAMENTO RECEBIDO" a um pagamento já registrado                 | Depois    |
| Antecipação de parcelas com desconto (fica para depois, como no planejamento)   | Depois    |

### Validações da Fase 10 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 160 de 160 (13 novos)         |
| Testes do banco (pgTAP)           | OK, 197 de 197 (66 novos)         |
| Testes ponta a ponta (Playwright) | OK, 84 de 84 (10 novos)           |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |
| Dependências                      | 0 vulnerabilidades, nenhuma nova  |

## Fase 9 — itens

| Item                                                                 | Status                      |
| -------------------------------------------------------------------- | --------------------------- |
| Filtros por mês, ano, categoria e conta, guardados na URL (D-56)     | Concluído                   |
| Mensal: totais do período e receitas, despesas e resultado mês a mês | Concluído                   |
| Por categoria: despesas ou receitas do período                       | Concluído                   |
| Evolução: saldo no fim de cada mês, total ou por conta (D-54)        | Concluído                   |
| Comparar períodos: totais e categorias, com diferença e variação     | Concluído                   |
| Agregação no banco, totais iguais aos do painel (D-55)               | Concluído                   |
| Gráficos com legenda, tooltip e valores em tabela (D-57)             | Concluído                   |
| Estado vazio "Sem dados neste período"                               | Concluído                   |
| Despesas de cartão nos relatórios                                    | Concluído na Fase 10 (D-59) |

### Validações da Fase 9 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 147 de 147 (23 novos)         |
| Testes do banco (pgTAP)           | OK, 131 de 131 (14 novos)         |
| Testes ponta a ponta (Playwright) | OK, 74 de 74 (9 novos)            |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |
| Dependências                      | 0 vulnerabilidades, nenhuma nova  |

## Fase 8 — itens

| Item                                                             | Status                 |
| ---------------------------------------------------------------- | ---------------------- |
| Decisão T3: arquivo até 4 MB, envio direto                       | Aprovada               |
| Leitura de OFX 1.x e 2.x (UTF-8 e Windows-1252)                  | Concluído              |
| Leitura de CSV com mapeamento de colunas lembrado por conta      | Concluído              |
| Prévia com edição de descrição e categoria e marcação por linha  | Concluído              |
| Duplicidade: já importada, provável, parecida e arquivo repetido | Concluído              |
| Confirmação tudo ou nada no banco                                | Concluído              |
| Histórico com desfazer preservando alterações                    | Concluído              |
| Limites: 4 MB e 5.000 movimentações (testado com 5.000)          | Concluído              |
| Transferência entre contas próprias reconhecida na importação    | Não previsto; ver D-50 |

### Validações da Fase 8 (15/12/2026)

| Validação                         | Resultado                                                  |
| --------------------------------- | ---------------------------------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos                                     |
| Testes unitários (Vitest)         | OK, 124 de 124 (34 novos)                                  |
| Testes do banco (pgTAP)           | OK, 117 de 117 (16 novos)                                  |
| Testes ponta a ponta (Playwright) | OK, 65 de 65 (7 novos)                                     |
| Importação de 5.000 linhas        | OK: prévia em 2,3 s e gravação em 4,8 s, no ambiente local |
| Teste do build com server-only    | OK, build bloqueado como esperado                          |
| Build de produção                 | OK                                                         |
| Dependências                      | 0 vulnerabilidades (Papa Parse 5.7.2 adicionado)           |

## Fase 7 — itens

| Item                                                                        | Status    |
| --------------------------------------------------------------------------- | --------- |
| Saldo atual por conta e saldo total das contas ativas                       | Concluído |
| Página da conta com extrato do mês                                          | Concluído |
| Editar conta (inclusive saldo inicial e data)                               | Concluído |
| Arquivar e reativar conta (D-46)                                            | Concluído |
| Excluir conta sem movimentações; com histórico, orientar a arquivar (D-47)  | Concluído |
| Transferências: registrar, editar, excluir, filtrar (D-45)                  | Concluído |
| Banco recusa movimentação nova em conta arquivada                           | Concluído |
| Correção: editar movimentação com categoria arquivada não troca a categoria | Concluído |

### Validações da Fase 7 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 90 de 90                      |
| Testes do banco (pgTAP)           | OK, 101 de 101 (11 novos)         |
| Testes ponta a ponta (Playwright) | OK, 58 de 58 (9 novos)            |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |
| Dependências                      | 0 vulnerabilidades                |

## Fase 6 — itens

| Item                                                                | Status              |
| ------------------------------------------------------------------- | ------------------- |
| Lançamento rápido (despesa e receita) em 3 toques                   | Concluído           |
| Lista por dia com filtros (mês, tipo, situação, categoria, conta)   | Concluído           |
| Busca pela descrição e totais do filtro                             | Concluído           |
| Edição, marcar como paga e exclusão com confirmação                 | Concluído           |
| Categorias personalizadas (criar, renomear, cor, arquivar, excluir) | Concluído           |
| Cadastro mínimo de conta (D-38)                                     | Concluído           |
| Transferências                                                      | Concluído na Fase 7 |

Ajuste pós-fase (PR 5, D-44): todos os campos de data usam DD/MM/AAAA com máscara e validação no servidor. Validado com 85 de 85 testes unitários e 49 de 49 ponta a ponta.

### Validações da Fase 6 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 81 de 81                      |
| Testes do banco (pgTAP)           | OK, 90 de 90                      |
| Testes ponta a ponta (Playwright) | OK, 48 de 48 (8 novos)            |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |
| Dependências                      | 0 vulnerabilidades                |

## Fase 5 — itens

| Item                                                            | Status                      |
| --------------------------------------------------------------- | --------------------------- |
| P2 decidida                                                     | Concluído                   |
| Views `account_balances` e `monthly_summary` (security_invoker) | Concluído                   |
| Saldo atual, receitas, despesas e resultado do mês              | Concluído                   |
| Pendentes separados nos totais (P2)                             | Concluído                   |
| Comparação com o mês anterior                                   | Concluído                   |
| Gráfico de receitas x despesas (6 meses)                        | Concluído                   |
| Despesas por categoria                                          | Concluído                   |
| Últimas movimentações                                           | Concluído                   |
| Contas a pagar e a receber (com atrasadas)                      | Concluído                   |
| Seletor de período                                              | Concluído                   |
| Despesas de cartão no resumo                                    | Concluído na Fase 10 (D-59) |

### Validações da Fase 5 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 43 de 43                      |
| Testes do banco (pgTAP)           | OK, 85 de 85                      |
| Testes ponta a ponta (Playwright) | OK, 40 de 40 (6 novos do painel)  |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |

## Fase 4 — itens

| Item                                                        | Status                         |
| ----------------------------------------------------------- | ------------------------------ |
| P1, P3 e P6 decididas                                       | Concluído                      |
| Protótipo de autenticação: 8 testes de F3                   | Concluído (8 de 8)             |
| Migrations: 11 tabelas, constraints, índices                | Concluído                      |
| RLS em todas as tabelas e isolamento A x B                  | Concluído                      |
| Gatilho de cadastro (perfil + 18 categorias)                | Concluído                      |
| Gatilhos de integridade (categoria, meta, updated_at)       | Concluído                      |
| Cadastro, login, recuperação e redefinição de senha, logout | Concluído                      |
| Proteção das rotas (proxy)                                  | Concluído                      |
| Perfil: nome, troca de senha, sair de todos os aparelhos    | Concluído                      |
| Views e funções de negócio                                  | Nas fases 5, 8, 10 e 11 (D-27) |

### Validações da Fase 4 (15/12/2026)

| Validação                         | Resultado                         |
| --------------------------------- | --------------------------------- |
| Tipos, lint, formatação           | OK, 0 erros e 0 avisos            |
| Testes unitários (Vitest)         | OK, 27 de 27                      |
| Testes do banco (pgTAP)           | OK, 73 de 73                      |
| Testes ponta a ponta (Playwright) | OK, 37 de 37                      |
| Teste do build com server-only    | OK, build bloqueado como esperado |
| Build de produção                 | OK                                |
| Dependências                      | 0 vulnerabilidades                |

### F3 — testes do protótipo de autenticação

| Teste                                              | Resultado                                                  |
| -------------------------------------------------- | ---------------------------------------------------------- |
| 1. Atributos dos cookies                           | OK                                                         |
| 2. Renovação após o vencimento                     | OK                                                         |
| 3. Renovações simultâneas                          | OK                                                         |
| 4. Aba antiga com formulário                       | OK                                                         |
| 5. Logout e cookie antigo                          | OK, após a decisão D-26 (antes: acesso até o token vencer) |
| 6. CSRF em Server Action                           | OK                                                         |
| 7. Links de e-mail em outro navegador              | OK                                                         |
| 8. Cliente de servidor no navegador quebra o build | OK                                                         |

## Fase 3 — itens

| Item                                                          | Status                        |
| ------------------------------------------------------------- | ----------------------------- |
| Tema escuro com a paleta oficial (variáveis CSS)              | Concluído                     |
| Texto escuro nos botões verdes (T4)                           | Concluído                     |
| Tipografia (Geist, algarismos tabulares)                      | Concluído                     |
| Barra lateral (computador e tablet)                           | Concluído                     |
| Barra inferior com "+" e menu "Mais" (P8)                     | Concluído                     |
| Rotas da área logada com estados vazios explicativos          | Concluído                     |
| Página 404 e esqueleto de carregamento                        | Concluído                     |
| Componentes compartilhados: PageHeader, EmptyState, MoneyText | Concluído                     |
| Layout revisado em 375, 768 e 1440 px                         | Concluído (testes e capturas) |

### Validações da Fase 3 (14/12/2026)

| Validação            | Resultado                                                            |
| -------------------- | -------------------------------------------------------------------- |
| Instalação limpa     | OK, 0 vulnerabilidades, nenhuma dependência nova                     |
| Tipos                | OK, 0 erros                                                          |
| Lint                 | OK, 0 erros e 0 avisos                                               |
| Formatação           | OK                                                                   |
| Testes unitários     | OK, 10 de 10 (dinheiro, navegação, utilitários)                      |
| Build de produção    | OK, 10 rotas estáticas                                               |
| Testes ponta a ponta | OK, 16 de 16                                                         |
| Responsividade       | 8 rotas × 3 larguras sem rolagem horizontal; fundo #101311 conferido |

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
| Varredura de segredos                                   | Concluído: Gitleaks no GitHub Actions (D-14)                    |
| Verificação das chaves JWT do projeto Supabase na nuvem | Concluído: ECC (P-256) como chave atual                         |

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

1. Feito na Fase 13: "Access token expiry time" em 600 segundos.
2. Feito na Fase 13: migrations e configurações de Auth aplicadas na nuvem; modelos de e-mail aguardam o SMTP próprio (P11).

## Pendências técnicas registradas

- Antes de abrir o cadastro a outras pessoas (P11): configurar SMTP próprio com um Gmail dedicado e senha de app, aplicar os modelos de `supabase/templates/` (links passam a valer em qualquer navegador) e conferir em produção o isolamento entre dois usuários.
- Toda tabela ou view nova precisa de GRANT explícito na própria migration (D-75); o teste `15_api_grants` cobra isso.
- Recomendado ativar Dependency graph e Dependabot alerts no repositório (gratuito, feito por você no GitHub).
- Todas as decisões T1 a T4 e P1 a P12 estão aprovadas.
- Limite de 4 MB por arquivo de extrato (T3) mantido; cabe no padrão da Vercel.
- Informação do Security Advisor (desempenho, não segurança): chaves estrangeiras compostas sem índice próprio. Não pesa com o volume atual; avaliar índices se as tabelas crescerem muito.
