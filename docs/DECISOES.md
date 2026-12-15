# Registro de decisões — Finanças do Noia

Cada decisão traz data, status e motivo. As decisões de negócio da Fase 1 (13 regras aprovadas na revisão final) estão no documento de planejamento:
https://claude.ai/artifact/2m4XrgJs1t6RUdBWvg1kDb

## Decisões técnicas da Fase 1

| ID  | Decisão                         | Recomendação do planejamento                  | Precisa antes da fase | Status                     |
| --- | ------------------------------- | --------------------------------------------- | --------------------- | -------------------------- |
| T1  | Onde fica a exclusão de conta   | Edge Function com a chave só no Supabase (F4) | 12                    | **Aprovada em 15/12/2026** |
| T2  | Nomes de rotas e código         | Rotas em português, código em inglês          | 2                     | **Aprovada em 14/12/2026** |
| T3  | Envio de arquivos de importação | Até 4 MB, envio direto por Server Action      | 8                     | **Aprovada em 15/12/2026** |
| T4  | Cor do texto nos botões verdes  | Texto escuro `#101311`, por contraste         | 3                     | **Aprovada em 14/12/2026** |

Pendências de regras de negócio: P1, P3, P6 e P8 aprovadas (ver abaixo); P2, P4, P5 e P7 foram aprovadas nas fases seguintes (ver cada fase).

### T2 — Convenção de idioma (aprovada em 14/12/2026)

Aprovada pelo responsável do projeto com estas palavras: "Rotas, URLs e caminhos de navegação: português. Código-fonte, nomes de variáveis, funções, componentes, tabelas e propriedades: inglês."

Motivo: as URLs ficam legíveis para o público brasileiro, e o código segue o padrão das bibliotecas e da documentação técnica.

## Decisões da Fase 2 (14/12/2026)

### D-01 — Gerenciador de pacotes: npm

npm já vem com o Node e não introduz ferramenta nova. O `package-lock.json` é versionado. O `.npmrc` define `save-exact=true` (toda dependência nova entra sem `^` ou `~`) e `engine-strict=true`.

### D-02 — Node.js 22 LTS

`.nvmrc` com `22` e `engines.node` `>=22.12.0 <23`. `@types/node` fixado em 22.20.8 para corresponder ao runtime. Era necessário porque o Vitest 5.1.2 exige `@types/node` 22 ou 24+, e o gerador tinha instalado a linha 20.

### D-03 — Versões exatas

Todas as dependências estão com versão exata (sem `^` ou `~`). O `create-next-app` e o `shadcn init` instalam com `^`; as versões foram refixadas manualmente. As versões estão em STATUS.md.

### D-04 — shadcn/ui com o padrão atual `base-nova`

O `shadcn init` 4.24.1 usa o estilo `base-nova`, construído sobre `@base-ui/react`, e o pacote `cn` no lugar de `clsx` + `tailwind-merge`. Mantivemos o padrão oficial em vez de forçar o estilo antigo baseado em Radix, para não fugir do caminho suportado pela ferramenta. O componente `components/ui/button.tsx` foi criado pelo próprio `init` e mantido.

### D-05 — Paleta de cores adiada para a Fase 3

O `app/globals.css` está com os tokens neutros padrão do shadcn. A paleta do projeto (#101311, #19231D, #16A36A etc.) e o tema escuro serão aplicados na Fase 3 (identidade visual), não nesta fase.

### D-06 — Bibliotecas instaladas por fase

Só está instalado o que a Fase 2 usa. Estas bibliotecas previstas no planejamento serão instaladas na fase em que entram: `@supabase/supabase-js` e `@supabase/ssr` (Fase 4), `zod` e `react-hook-form` (Fases 4 e 6), `recharts` (Fase 5/9), `papaparse` (Fase 8), `date-fns` (quando necessário).

### D-07 — Supabase CLI como dependência de desenvolvimento

A CLI (`supabase@3.6.0`) está no `devDependencies`, com versão fixa, e roda via `npx`. Assim todos usam a mesma versão sem instalação global. Ela precisa de Docker para subir o ambiente local. A CLI sugeriu uma "nova stack local" experimental; ela não foi adotada.

### D-08 — `cacheComponents` mantido como gerado

O `create-next-app@16.5.1` ativa `cacheComponents: true` e `partialPrefetching: true`. Mantivemos o padrão. Na Fase 4 será conferido se as páginas autenticadas ficam dinâmicas e não são cacheadas entre usuários.

### D-09 — `typecheck` roda `next typegen` antes do `tsc`

Os tipos globais `LayoutProps` e `PageProps` são gerados pelo Next em `.next/`. Numa instalação limpa eles não existem, e o `tsc` falhava. O script `typecheck` agora é `next typegen && tsc --noEmit`, que é o caminho oficial do Next 16.

### D-10 — Hosts liberados na rede do ambiente de desenvolvimento

Para concluir a configuração foram liberados no ambiente de nuvem do Claude: `ui.shadcn.com` (registro do shadcn) e `cdn.playwright.dev` (download do navegador do Playwright). Isso afeta apenas o ambiente de desenvolvimento do Claude, não o app.

### D-11 — Fonte Geist via `next/font`

Mantida a fonte Geist gerada pelo `create-next-app`, agora exposta como `--font-sans`, que é a variável que o tema do shadcn espera. A escolha tipográfica definitiva pertence à Fase 3.

### D-12 — Config do Supabase em `config.jsonc`

O planejamento citava `supabase/config.toml`. A CLI 3.6.0 gera `supabase/config.jsonc`, que é o formato atual. Mesmo conteúdo, formato novo; nada mais muda.

### D-13 — Pastas criadas só quando usadas

A estrutura aprovada (seção 3 do planejamento, com `features/`, `components/shared/`, `lib/supabase/`, `types/`, `supabase/migrations/`, `supabase/functions/` e `supabase/tests/`) não foi alterada. As pastas serão criadas na fase que as usa, para não deixar diretórios vazios nem antecipar funcionalidades.

### D-14 — Varredura de segredos com Gitleaks no GitHub Actions (aprovada em 14/12/2026)

O GitHub Secret Protection (varredura de segredos e bloqueio de push em repositório privado) não está disponível no plano da conta. O responsável pelo projeto aprovou a alternativa: Gitleaks 8.30.1, executado pelo workflow `.github/workflows/secret-scan.yml` em todo push e pull request, varrendo todo o histórico.

- O binário é baixado do release oficial com versão fixa e checksum SHA-256 verificado. Não há dependência npm nova.
- `actions/checkout` está fixado por commit (v7.0.1) e não guarda credenciais.
- `--redact` impede que um segredo encontrado apareça no log.
- Limite conhecido: o Gitleaks avisa (a verificação falha), mas não impede o push. Se um segredo vazar, a chave deve ser revogada e trocada no serviço de origem, além de removida do código.

### D-15 — Assinatura JWT do Supabase (verificada em 14/12/2026)

O projeto Supabase de desenvolvimento tem a chave **ECC (P-256) como Current key**. A chave legada HS256 (Shared Secret) também aparece na lista. Isso atende ao planejamento: os tokens são assinados com chave assimétrica, e o `getClaims()` pode validá-los pela chave pública (JWKS), sem consultar o servidor de autenticação a cada requisição. O Supabase local também assina com ES256. Na Fase 4, quando nenhum código depender mais dela, a chave legada HS256 deve ser revogada.

## Decisões da Fase 3 (14/12/2026)

### P8 — Navegação no celular (aprovada em 14/12/2026)

Barra inferior com Painel, Movimentações, botão central "+" (lançamento rápido), Cartões e menu "Mais". O menu "Mais" contém Contas, Relatórios, Metas, Importar extrato e Configurações. A lista vive em um único arquivo (`components/layout/nav-items.ts`), usado pela barra lateral e pela barra inferior, e um teste unitário garante que ela segue esta decisão.

### T4 — Texto dos botões verdes (aprovada em 14/12/2026)

Texto escuro `#101311` sobre fundo verde `#16A36A` (contraste 5,8:1, acima do mínimo WCAG de 4,5:1). Aplicado pela variável `--primary-foreground`.

### D-16 — Tema implementado como variáveis CSS

A paleta oficial fica em variáveis `--palette-*` no `:root` de `app/globals.css`, e os tokens do shadcn/ui (`--background`, `--primary`, `--card` etc.) apontam para elas. O tema escuro é o padrão (`class="dark"` e `color-scheme: dark`). Um tema claro futuro será outro conjunto dessas variáveis. Também foram criados os tokens `income` (verde claro) e `expense` (#F18B8B), usados como `text-income` e `text-expense`.

### D-17 — Um tom derivado fora da paleta

As superfícies de hover, seleção e fundo secundário usam `#223029`, um tom entre o fundo dos cartões (#19231D) e a borda (#303B33). A paleta não tem uma cor para esse papel, e usar o próprio cartão não daria contraste suficiente para indicar seleção.

### D-18 — Tipografia Geist mantida

A fonte Geist (sans e mono, via `next/font`) foi mantida como tipografia definitiva: é moderna, legível em telas pequenas e tem algarismos tabulares, usados nos valores financeiros (`tabular-nums`).

### D-19 — Layout responsivo em três faixas

- Até 767 px (celular): barra superior com a marca e barra inferior de navegação.
- De 768 a 1023 px (tablet): barra lateral compacta, só com ícones (com nome acessível e dica ao passar o mouse).
- A partir de 1024 px (computador): barra lateral completa e botão "Novo lançamento" no topo.

### D-20 — Páginas provisórias e lançamento rápido

Cada rota da área logada mostra um estado vazio "Em construção" que diz o que a área vai oferecer, sem dados fictícios. O botão "+" e o "Novo lançamento" abrem a folha de lançamento, que informa que o registro chega na etapa de receitas e despesas. Nenhum valor é gravado ou simulado. A raiz `/` redireciona para `/painel`; na Fase 4, quem não estiver logado irá para o login.

### D-21 — Componentes compartilhados criados agora e adiados

Criados na Fase 3: `PageHeader`, `EmptyState`, `MoneyText` (com `lib/money.ts`, que formata centavos sem ponto flutuante) e os componentes `Sheet` e `Skeleton` do shadcn/ui (sem dependências novas). Adiados para a fase que os usa, para não criar código sem uso: `MoneyInput` e `DatePicker` (formulários, Fase 6), `ConfirmDialog` (primeira exclusão, Fase 6) e o aviso flutuante de sucesso e erro (primeira ação, Fase 4).

### D-22 — `target` do TypeScript em ES2022

O `target` passou de ES2017 para ES2022 para permitir literais `BigInt` (formatação exata de centavos). Como o projeto usa `noEmit` e o código é compilado pelo Next.js (SWC), isso afeta só a verificação de tipos. Os navegadores suportados pelo Next.js 16 já têm `BigInt`.

### D-23 — Pasta `components/layout/`

Os componentes do esqueleto da área logada (barra lateral, barra inferior, topo, marca e lista de destinos) ficam em `components/layout/`, separados dos componentes reutilizáveis de `components/shared/`.

## Decisões da Fase 4 (15/12/2026)

### P1 — Saldo e data do saldo inicial (aprovada em 15/12/2026)

Só contam no saldo da conta as movimentações a partir da data do saldo inicial, inclusive o próprio dia. As anteriores aparecem no histórico e nos relatórios, mas não mudam o saldo. Será aplicada na view `account_balances` (Fase 5, junto com a P2).

### P3 — Semântica das datas (aprovada em 15/12/2026)

`occurred_on` (data da movimentação) define o mês nos totais e relatórios. `due_on` (vencimento) orienta contas a pagar e a receber. `paid_on` (pagamento) é quando o dinheiro se moveu e define o saldo da conta; existe exatamente quando o status é pago (check no banco).

### P6 — Categorias iniciais (aprovada em 15/12/2026)

18 categorias criadas no cadastro: 6 de receita (Salário, Freelance, Vendas, Investimentos, Aluguel recebido, Outras receitas) e 12 de despesa (Moradia, Alimentação, Transporte, Saúde, Educação, Lazer, Compras, Assinaturas, Contas domésticas, Impostos, Juros e tarifas, Outros), com ícones do Lucide e cores suaves distintas nas despesas. O usuário pode personalizar depois.

### D-24 — Validade do token de acesso

- Local: 120 segundos, para que os testes exercitem a renovação de sessão (a biblioteca renova quando faltam 90 s).
- Nuvem: **600 segundos (10 minutos)**, decisão do responsável em 15/12/2026 (ver D-26). Configurado no painel do Supabase.

### D-25 — Formulários de autenticação e perfil sem React Hook Form

As telas desta fase usam Server Actions com `useActionState` e validação Zod no servidor, num único componente (`ActionForm`). Funcionam até sem JavaScript. O React Hook Form previsto no planejamento continua previsto para os formulários maiores (lançamentos, Fase 6); não foi substituído, só não era necessário aqui.

### D-26 — getUser() no proxy (F3, teste 5; aprovada em 15/12/2026)

O teste 5 do protótipo mostrou que, depois de sair, uma cópia guardada do cookie ainda dava acesso até o token de acesso vencer, porque `getClaims()` só confere a assinatura. Decisão do responsável: o proxy usa `getUser()`, que consulta o servidor de autenticação e recusa na hora uma sessão encerrada; e o token na nuvem passa a valer 10 minutos, o que limita o uso direto da API com um token copiado. Server Actions e consultas continuam usando `getClaims()` nas verificações comuns e `getUser()` nas sensíveis. Custo: uma consulta ao Auth por navegação (medido localmente: 5 a 30 ms).

### D-27 — Views e funções de negócio na fase de cada uma

As 11 tabelas, constraints, RLS, o gatilho de cadastro e os gatilhos de integridade (categoria do tipo certo, saldo de meta não negativo, `updated_at`) foram criados agora. As views e funções que dependem de regras ainda pendentes ficam para a fase em que são usadas: `account_balances` e `monthly_summary` (Fase 5, depois da P2), funções de importação (Fase 8), `invoice_totals`, `card_limits` e funções de cartão (Fase 10, depois de P4 e P5) e `goal_progress` (Fase 11).

### D-28 — Dados do usuário sempre renderizados por requisição

O cliente Supabase de servidor chama `connection()` antes de ler os cookies. Assim nada que dependa do usuário é pré-renderizado ou guardado em cache compartilhado, mesmo com `cacheComponents` ativo (reavaliação da D-08). As partes da página sem dados do usuário continuam estáticas.

### D-29 — Regras de senha e sessão no Supabase Auth

Senha mínima de 8 caracteres; confirmação de e-mail obrigatória; troca de senha exige a senha atual (`require_current_password`), exceto na sessão aberta pelo link de recuperação. Os e-mails de confirmação e recuperação usam modelos em português com `token_hash` (pasta `supabase/templates/`).

### D-30 — Tipos do banco gerados

`types/database.ts` é gerado pela Supabase CLI (`npm run db:types`) e usado pelo cliente de servidor, para que toda consulta seja tipada.

### D-31 — Teste do build com server-only

`npm run test:build-guard` copia o projeto para uma pasta temporária, adiciona um componente de cliente que importa o cliente de servidor e confirma que o build é bloqueado pelo `server-only` (F3, teste 8).

### D-32 — AGENTS.md gerado pelo `next dev` fica fora do Git

O Next.js 16.5 recria um `AGENTS.md` com instruções para assistentes de IA a cada `next dev`. Como na Fase 2 optamos por não ter esse arquivo, ele foi adicionado ao `.gitignore`.

## Decisões da Fase 5 (15/12/2026)

### P2 — Pendentes nos totais e no saldo (aprovada em 15/12/2026)

Opção escolhida: "Sim, separando o pendente". Os totais do mês (receitas, despesas e resultado) somam pagos e pendentes, e cada cartão mostra à parte quanto ainda está pendente. O saldo das contas só muda com o que foi pago (P3). Aplicada nas views `monthly_summary` e `account_balances`.

### D-33 — Despesas de cartão entram no resumo na Fase 10

`monthly_summary` considera só receitas e despesas de conta bancária. As despesas de cartão (`card_transactions`) entram junto com as regras de fatura (P4 e P5), na Fase 10. Pagamento de fatura e transferência nunca entram em receitas ou despesas.

### D-34 — Contas a pagar e a receber no painel

São as movimentações pendentes com vencimento (ou, sem vencimento, data da movimentação) até o fim do mês escolhido, inclusive as atrasadas de meses anteriores. O painel mostra as 5 mais próximas, o total e quantas estão atrasadas.

### D-35 — Período do painel na URL

O mês escolhido vai na URL (`/painel?mes=2026-11`). Mês inválido volta ao mês atual. O seletor usa links comuns, então funciona sem JavaScript e o botão "voltar" do navegador volta ao mês anterior. O mês atual segue o fuso de São Paulo.

### D-36 — Datas com Intl, sem date-fns por enquanto

`lib/dates.ts` resolve o fuso de São Paulo e a aritmética de meses com `Intl` e strings `AAAA-MM-DD`, sem dependência nova. O date-fns previsto no planejamento entra quando houver necessidade real (por exemplo, o seletor de datas da Fase 6).

### D-37 — Gráfico com shadcn/ui chart e Recharts 3.11.3

O componente `chart` do shadcn/ui foi adicionado com Recharts 3.11.3 (versão do planejamento; o shadcn sugeria 3.8.0). O original injetava as cores com `dangerouslySetInnerHTML`, proibido pela regra `react/no-danger`; foi ajustado para passar as cores como variáveis CSS no `style`. As cores do gráfico são as da identidade visual (verde claro e #F18B8B); a legenda e o tooltip nomeiam cada série e há uma tabela equivalente para leitores de tela.

## Decisões da Fase 6 (15/12/2026)

### D-38 — Cadastro mínimo de conta na Fase 6 (aprovada em 15/12/2026)

Opção escolhida: "Cadastro simples de conta já". Para lançar receitas e despesas é preciso uma conta, e o cadastro completo é da Fase 7. A Fase 6 inclui só criar e listar contas (banco, nome, tipo, saldo inicial e data). Edição, arquivamento, saldo por conta e transferências continuam na Fase 7.

### D-39 — Tipo da categoria não muda

Depois de criada, uma categoria não troca entre receita e despesa: isso deixaria movimentações antigas com categoria do tipo errado. A interface não oferece a troca e o gatilho `prevent_category_kind_change` recusa no banco. Categorias padrão podem ser renomeadas, recoloridas e arquivadas, mas não excluídas. Personalizadas só podem ser excluídas sem movimentações (a FK impede); com movimentações, o caminho é arquivar.

### D-40 — Lançamento rápido em 3 toques

O "+" abre a folha com o valor já focado, tipo despesa, situação paga, data de hoje (São Paulo), a primeira conta e a categoria "Outros" (ou "Outras receitas"). Descrição vazia vira o nome da categoria. Assim uma despesa é registrada com "+", o valor e "Registrar despesa".

### D-41 — Opções da folha carregadas ao abrir

A folha de lançamento fica no layout. Contas e categorias são lidas por uma Server Action de leitura a cada abertura, para refletir na hora o que acabou de ser cadastrado, sem buscar esses dados em todas as páginas.

### D-42 — Campo de data nativo (substituída pela D-44)

As datas dos formulários usam o seletor nativo do navegador (`type="date"`), que no celular abre o calendário do sistema. O formato exibido segue o idioma do aparelho: em português aparece DD/MM/AAAA. O valor enviado ao servidor é sempre AAAA-MM-DD. Nas capturas automáticas, o navegador de teste roda em inglês e mostra MM/DD/AAAA.

### D-43 — Formulários sem React Hook Form e avisos na própria tela

Mantida a abordagem da D-25: formulários com Server Actions e `useActionState`, validação com Zod no servidor e erros ao lado de cada campo. As mensagens de sucesso e erro de ações de lista (excluir, marcar como paga, arquivar) aparecem numa região anunciada a leitores de tela no topo da lista, sem biblioteca de notificações.

### D-44 — Datas sempre em DD/MM/AAAA (aprovada em 15/12/2026)

A pedido do responsável ("a data pode deixar padrão português, DD/MM/AAAA"), os campos de data deixaram de usar o seletor nativo do navegador. Agora são campos de texto com máscara DD/MM/AAAA (barras automáticas, teclado numérico no celular), iguais em qualquer aparelho. O servidor aceita DD/MM/AAAA, recusa datas inexistentes (como 31/02) e grava AAAA-MM-DD no banco.

## Decisões da Fase 7 (15/12/2026)

### D-45 — Transferência no lançamento rápido

A folha de lançamento ganhou a aba Transferência, ao lado de Despesa e Receita (seção 8 do planejamento). A transferência é uma linha só em `transactions` (R8): sempre paga na data informada, sem categoria, situação ou vencimento. Descrição vazia vira "Transferência". Editar ou excluir muda os dois lados juntos. Com menos de duas contas ativas, a aba orienta a cadastrar outra conta. Em Movimentações, transferências aparecem com filtro próprio e ficam fora dos totais de receitas e despesas. No extrato de uma conta, aparecem como entrada ou saída daquela conta.

### D-46 — Conta arquivada

Arquivar tira a conta das listas de lançamento e do saldo total (painel e página Contas), mas o histórico e o saldo continuam visíveis em "Arquivadas", e a conta pode ser reativada. O gatilho `check_account_active` recusa no banco movimentação nova numa conta arquivada, inclusive como destino de transferência, e recusa mover uma movimentação existente para ela. Editar uma movimentação antiga dessa conta continua permitido: o formulário mostra a conta como "(arquivada)" para a edição não trocar a conta sem querer. A confirmação de arquivar avisa quando o saldo não é zero.

A mesma proteção do formulário vale para categorias arquivadas. Isso corrige um defeito da Fase 6: editar uma movimentação cuja categoria tinha sido arquivada trocava a categoria pela primeira da lista.

### D-47 — Edição e exclusão de conta

Todos os dados da conta podem ser editados, inclusive saldo inicial e data; o saldo é recalculado pela view `account_balances` (P1). Conta sem movimentações pode ser excluída. Com movimentações, a chave estrangeira do banco recusa a exclusão e a tela orienta a arquivar (regra "Conta com movimentações: não exclui, pode ser arquivada" do planejamento).

### D-48 — Página da conta e rotas com parâmetro

Cada conta tem a página `/contas/[id]` com saldo atual, saldo inicial, ações (editar, arquivar ou reativar, excluir) e o extrato do mês, que reaproveita a lista de Movimentações. Id inválido ou de outra pessoa mostra "Página não encontrada" (o RLS não devolve a linha). Por ser a primeira rota com parâmetro dinâmico, as leituras do endereço no layout (`usePathname` no destaque da navegação e no fechamento da folha) foram movidas para componentes pequenos dentro de `Suspense`, como pede o Next.js 16 com Cache Components; o restante do layout continua pré-renderizado.

## Decisões da Fase 8 (15/12/2026)

### T3 — Arquivo de extrato até 4 MB, envio direto (aprovada em 15/12/2026)

Opção escolhida: "Até 4 MB, envio direto". O arquivo vai por Server Action, com `experimental.serverActions.bodySizeLimit` em 4,4 MB (folga para o envio multipart), abaixo dos 4,5 MB que as funções da Vercel aceitam no padrão. O limite maior de 20 MiB da Vercel está em beta e exige funções com 4 GB de memória ([anúncio de 20/11/2026](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib)). Medido: um OFX com 5.000 movimentações (o máximo por importação) tem cerca de 570 KB.

### D-49 — Prévia sem gravar; confirmação tudo ou nada

A Server Action de prévia lê o arquivo (UTF-8 ou Windows-1252), interpreta e compara com a conta, sem gravar nada. A confirmação valida tudo de novo com Zod e chama `confirm_import()`, que grava o lote e as linhas numa única transação. Se qualquer linha falhar (FITID repetido, categoria do tipo errado, conta arquivada ou de outra pessoa), nada é gravado e a tela explica o motivo. O arquivo não é guardado: só nome, hash SHA-256 e resumo.

### D-50 — Como as linhas entram

Valor positivo vira receita; negativo, despesa. As linhas entram pagas, na data do extrato. Transferências entre as próprias contas não são reconhecidas automaticamente: se o extrato de cada conta for importado, cada lado entra como despesa ou receita. A prévia avisa ("parecida com...") quando a conta já tem uma movimentação de mesmo valor em até 2 dias, inclusive uma transferência registrada à mão, e o usuário pode desmarcar a linha.

### D-51 — Categoria na prévia

A categoria é sugerida pelo histórico do próprio usuário (mesma descrição, ou mesmas três primeiras palavras, do mesmo tipo). Sem histórico, a linha fica "Sem categoria", como no planejamento, e a confirmação pede a escolha. Um botão preenche as sem categoria com "Outros" ou "Outras receitas" de uma vez.

### D-52 — Desfazer mantém as linhas alteradas ligadas ao lote

`undo_import()` remove as linhas do lote que o usuário não alterou e mantém as alteradas. O gatilho `mark_import_user_modified` marca a alteração no banco, não só no app. Diferente do texto do planejamento, que falava em desligar as mantidas do lote, elas continuam ligadas a ele: é isso que permite a opção "remover também as mantidas", com nova confirmação (`remove_kept_import_rows()`). O lote nunca é apagado; fica marcado como desfeito, com as contagens.

### D-53 — Leitura de CSV e mapeamento lembrado

O CSV é lido com Papa Parse 5.7.2, previsto no planejamento e agora instalado. O sistema sugere as colunas pelo cabeçalho ou pelo conteúdo, e o usuário confirma data, descrição e valor (uma coluna ou crédito e débito). O mapeamento confirmado fica em `profiles.preferences.csvMappings`, por conta, e é sugerido no próximo arquivo dela. Linhas sem data válida e linhas de saldo são ignoradas, com aviso na prévia. O OFX é lido por um parser próprio, coberto por testes com arquivos fictícios no formato dos bancos brasileiros.

## Decisões da Fase 9 (15/12/2026)

### D-54 — Saldo na evolução: contas ativas, mesmas regras do painel

A aba Evolução mostra o saldo no fim de cada mês, calculado no banco por `balance_history()` com as mesmas regras de `account_balances` (P1, P2, P3): saldo inicial a partir do mês da sua data, mais o que foi pago até o fim de cada mês. Sem filtro de conta, soma só as contas ativas, como o "Saldo atual" do painel e o total da página Contas; no mês atual os dois valores coincidem (exceto pagamentos com data futura, que só entram no mês deles). Com uma conta escolhida, mostra o saldo dela, mesmo arquivada. O filtro de categoria não se aplica ao saldo, e a tela avisa.

### D-55 — Agregação no banco e totais iguais aos do painel

Os relatórios leem a view `monthly_account_summary`, que é o mesmo resumo de `monthly_summary` (painel) com a conta a mais no agrupamento, para o filtro por conta. O servidor só soma linhas já agregadas por mês, categoria e situação, com as mesmas funções puras do painel (`monthTotals`, agora também `periodTotals` e `totalsByCategory`). Um teste pgTAP garante que, somando as contas, a view nova dá exatamente o resumo do painel, e um teste Playwright compara os números das duas telas. As leituras paginam de 1.000 em 1.000 linhas (limite do PostgREST), para nenhum total ficar cortado.

### D-56 — Filtros e abas na URL

Filtros e abas ficam na URL (`/relatorios?aba=comparar&ano=2026&mes=12&categoria=…&conta=…&comparar=2025-12`), como em Movimentações: funcionam sem JavaScript, o botão "voltar" funciona e o endereço pode ser guardado. Mês vazio significa o ano inteiro. Sem parâmetros, o relatório abre no mês atual, como o painel. A aba Mensal mostra sempre os 12 meses do ano escolhido, com o mês escolhido destacado. Comparar períodos compara o período escolhido com o anterior (mês ou ano) por padrão, ou com qualquer um dos 24 meses anteriores, ou outro ano com dados.

### D-57 — Gráficos

Recharts, como definido. Receitas x despesas reaproveita o gráfico do painel (verde claro e #F18B8B, com legenda e tooltip). O saldo é uma linha só, sem legenda (o título nomeia a série), sem animação para nunca aparecer pela metade. Na comparação, o período escolhido usa o verde principal (#16A36A) e o comparado o cinza do texto secundário (#A7B4AB); o par foi validado no fundo dos cartões (separação 17,4 em visão normal e 10,8 com daltonismo, contraste acima de 3:1). Todo gráfico tem os mesmos valores em texto ou tabela ao lado, para leitores de tela e para quem não distingue cores.

## Decisões da Fase 10 (15/12/2026)

### P4 e P5 — aprovadas

P4 ("Datas fixas, editáveis"): o dia que não existe no mês vira o último dia; o vencimento é o primeiro dia de vencimento depois do fechamento; sem ajuste para fim de semana ou feriado; o usuário corrige as datas da fatura ainda aberta ("Corrigir datas"). P5 ("Completar a mesma compra"): quando um extrato mais antigo traz parcelas anteriores às conhecidas (por exemplo 01/10 e 02/10 de uma compra criada a partir da 03/10), elas entram na mesma compra.

### D-58 — Compra no dia do fechamento vai para a fatura seguinte

Uma compra entra na primeira fatura cujo fechamento é depois da data da compra (`card_reference_month_for`). Comprar no dia do fechamento já cai na próxima, como na maioria dos bancos. O mês de referência da fatura é o mês do fechamento: a fatura que fecha em 10/12 é a "Fatura de dezembro".

### D-59 — Despesa do cartão conta no mês da fatura, como paga

Nos totais do painel e dos relatórios, cada lançamento do cartão conta no mês de referência da fatura (não na data da compra), com situação "paga", porque a despesa já aconteceu; o que ainda não foi pago aparece como fatura em "Contas a pagar". Estornos e ajustes a crédito reduzem a despesa da categoria. Pagamento de fatura nunca é despesa (R2): sai do saldo da conta e aparece em Movimentações com link para a fatura, fora dos totais de receitas e despesas.

### D-60 — Exemplo de limite do planejamento (F1)

Na tabela do exemplo de F1, o limite disponível em 05/02 aparece como R$ 4.400,00, mas a fórmula do próprio planejamento (limite − lançado + pago) dá R$ 4.600,00. Vale a fórmula; o teste pgTAP `10_cards` confere esse valor.

### D-61 — Contas a pagar: uma linha por cartão

No painel, cada cartão aparece no máximo uma vez em "Contas a pagar": a fatura fechada mais recente, se ainda houver valor em aberto e o vencimento for até o fim do mês escolhido. O valor em aberto dela já inclui o saldo levado das anteriores (F1), então somar faturas antigas contaria a mesma dívida duas vezes. A linha leva à fatura.

### D-62 — Importação de fatura de cartão

O mesmo assistente de `/importar` recebe extratos de conta ou de cartão ("Extrato de"); no cartão há também o botão "Importar fatura". Regras, na ordem de R3:

- Todas as linhas do arquivo entram na fatura do extrato, sugerida pela data mais recente do arquivo e trocável na prévia. As parcelas seguintes de uma compra nova vão para as faturas dos meses seguintes.
- O sinal das compras é descoberto pelo próprio arquivo: o sinal mais comum (sem contar pagamentos) é o das compras. OFX de cartão costuma trazer compras negativas; muitos CSVs, positivas.
- FITID já gravado no cartão: linha desmarcada, e o banco pula a linha mesmo que ela seja marcada de novo.
- Parcela "NN/MM" de compra conhecida (mesmo número de parcelas, valor com até 1 centavo de diferença, descrição parecida): se a parcela já existe, só é ligada ao extrato (ganha o FITID); se é anterior às conhecidas, completa a compra (P5), com as parcelas do meio nas faturas seguintes.
- Parcela de compra que o app não conhece cria a compra com as parcelas daquela em diante. O total fica estimado (valor da parcela × parcelas) até a parcela 1 ser conhecida; aí passa a ser a soma real. Essa compra não muda de valor, parcelas ou data pela edição.
- Compra à vista com mesmo valor de um lançamento do cartão até 2 dias antes ou depois, ou parcela com mesma quantidade e valor de uma compra de outra descrição: aviso de possível duplicata, para o usuário decidir.
- Créditos viram estornos. Linhas de pagamento da fatura ("PAGAMENTO RECEBIDO") aparecem na prévia, sem poder ser marcadas: o pagamento é registrado na fatura, pela conta que pagou. Ligar essa linha a um pagamento já registrado, citado no planejamento, ficou para depois; hoje ela só é deixada de fora.
- `confirm_card_import()` grava tudo numa transação, trava o cartão e repete as checagens de FITID e de parcela conhecida.

### D-63 — Desfazer importação de cartão

`undo_import()` passou a tratar lotes de cartão, por compra: as parcelas que o lote criou numa compra saem juntas, a menos que alguma tenha sido alterada pelo usuário ou ligada por outro extrato (nesse caso a compra inteira fica, e pode ser removida depois em "remover as mantidas"). Estornos não alterados saem. Parcelas que o lote apenas ligou são desligadas, não removidas. Linhas de fatura fechada não podem ser excluídas (R6), com uma única exceção no gatilho: as linhas do próprio lote que está sendo desfeito, marcado na transação por `undo_import`. O gatilho `mark_card_import_user_modified` marca as alterações do usuário no banco.

### D-64 — Fatura ainda sem lançamentos

A fatura de um mês sem nenhum lançamento não é gravada; a tela a calcula com as mesmas contas da view `invoice_totals` (saldo levado das anteriores, valor em aberto considerando todos os pagamentos do cartão). Por isso "Pagar fatura" e "Corrigir datas" só aparecem quando a fatura já existe no banco.

## Decisões da Fase 11 (15/12/2026)

### D-65 — Progresso da meta calculado no banco

A view `goal_progress` (security_invoker) soma aportes e retiradas de cada meta e devolve o valor acumulado e o progresso com uma casa decimal. O percentual não é limitado a 100%: uma meta pode passar do valor desejado ("125,0%"); só a barra para em 100%. Os aportes não estão ligados a contas bancárias (a tabela não tem conta) e não alteram saldos: registram quanto foi separado para a meta.

### D-66 — Quanto guardar por mês

"Por mês" = o que falta dividido pelos meses até a data limite, arredondado para cima no centavo. O mês atual conta; o mês da data limite conta se o dia ainda não passou; mínimo de 1 mês. Sem data limite, não há valor mensal. Com a data vencida e a meta não atingida, a situação é "atrasada".

### D-67 — Concluir, arquivar e reativar

Quando a meta atinge o valor, a tela oferece "Concluir meta" (arquivada com motivo "concluída"); "Arquivar" em qualquer momento usa o motivo "cancelada". Metas concluídas e arquivadas ficam em grupos separados na lista e podem ser reativadas. O gatilho `guard_archived_goal` impede registrar, editar ou excluir aportes de meta arquivada, estendendo F2 ("registrar ou editar") também à exclusão, para o histórico de uma meta concluída não mudar; a exclusão em cascata da conta do usuário continua funcionando. Meta com aportes não pode ser excluída (a chave estrangeira impede): a tela orienta a arquivar.

## Decisões da Fase 12 (15/12/2026)

### T1 e P7 — aprovadas

T1 ("Edge Function no Supabase"): a exclusão de conta roda na função `delete-account`, a única peça com a chave secreta. P7 ("JSON completo + CSV de movimentações"): antes de excluir, a pessoa pode baixar um JSON com todos os dados e uma planilha CSV das movimentações; os dois ficam sempre disponíveis em Configurações.

### D-68 — Edge Function sem dependências

A função fala com a API de autenticação do próprio projeto por `fetch` (usuário pelo token, login temporário para conferir a senha, encerramento dessa sessão, exclusão pela API administrativa), em vez de importar o supabase-js. Assim nada é baixado em tempo de execução e não há pacote de terceiros na peça que guarda a chave secreta. Segue F4: `verify_jwt` ligado, nenhum id aceito no corpo, resposta só com um status, nenhum log de cabeçalho, corpo ou variável. Usuário já inexistente responde "apagado" (idempotente). A Server Action tenta de novo até 2 vezes quando a resposta se perde.

### D-69 — Exclusão em cascata com o papel do Auth

O teste de ponta a ponta mostrou que a exclusão falhava para quem tinha aportes em metas ou compras parceladas: o Auth apaga com o papel `supabase_auth_admin`, que não tem acesso às tabelas do app, e os gatilhos `check_goal_balance` e `check_purchase_installments` liam outras tabelas ao apagar uma linha. A migration `20261215001100` faz esses dois gatilhos ignorarem exclusões feitas por esse papel (a cascata apaga tudo do usuário, não há saldo ou soma de parcelas a conferir). Para o app (`authenticated`) nada muda, e o pgTAP `14_account_deletion` confere isso. Não demos ao papel do Auth acesso às tabelas financeiras.

### D-70 — CSP com nonce e páginas sempre renderizadas na hora

CSP com nonce novo a cada requisição, gerado no `proxy.ts`: scripts só do próprio site ('self'), em linha só com o nonce, mais o script fixo do React liberado pelo hash; nada de 'unsafe-eval' nem 'unsafe-inline' em scripts; `object-src 'none'`, `frame-ancestors 'none'`, `base-uri` e `form-action` só o próprio site. Com Cache Components, a parte estática das páginas é gerada no build e sai sem nonce; por isso o layout raiz passou a renderizar tudo por requisição (só `<html>` e `<body>` ficam estáticos), como a documentação do Next.js indica para nonces. Custo: perde-se a pré-renderização das telas; para um app financeiro, com dados sempre do usuário, o ganho de segurança vale mais. Atributos `style` continuam liberados (`style-src-attr`), porque barras e gráficos usam largura e cor calculadas. O Zod roda em modo sem código gerado (`@/lib/zod`), para não precisar de eval. Cabeçalhos fixos no `next.config`: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP e CORP; HSTS só quando o site é HTTPS.

### D-71 — Exportação

JSON com todas as 11 tabelas do usuário, lidas pelo RLS em páginas de 1.000 linhas, com valores em centavos e um bloco "sobre" que explica o formato. CSV com `;` e BOM (abre direto no Excel em português), datas DD/MM/AAAA e valores no formato 1.234,56 com sinal; inclui as movimentações das contas e os lançamentos dos cartões. Textos livres que começam com =, +, - ou @ ganham um apóstrofo na frente, para a planilha não executá-los como fórmula.

### D-72 — Acessibilidade

Varredura automática com axe-core (regras WCAG 2.1 A e AA) em todas as telas, com dados, no computador e no celular; `@axe-core/playwright` entrou como dependência de desenvolvimento só para isso. Correções: linhas clicáveis passaram a ter o texto visível dentro do nome lido pelo leitor de tela (antes um `aria-label` o substituía); gráficos, que já têm os mesmos dados em tabela, não recebem mais foco de teclado; tabelas com rolagem horizontal recebem foco e nome; cada seção de Configurações é nomeada pelo título.

## Decisões da Fase 13

### P9 — Projeto Supabase de produção (aprovada em 15/12/2026)

Opção escolhida: "Usar o projeto atual". O projeto Supabase já existente (o mesmo verificado em D-15) passa a ser o de produção. Antes de aplicar as migrations, o responsável confere no painel se há usuários ou tabelas de teste e os remove. O desenvolvimento continua no Supabase local (Docker), como até aqui.

### P10 — Endereço do app (aprovada em 15/12/2026)

Opção escolhida: "Endereço gratuito .vercel.app". O app usa o endereço gratuito que a Vercel atribui ao projeto, sem domínio próprio. Consequência registrada: sem domínio, o envio de e-mails do Auth fica restrito a provedores que aceitam remetente sem domínio verificado (ver P11). Um domínio próprio pode ser adicionado depois sem mudar o código, só as URLs no Supabase e a variável `SITE_URL`.

### P11 — Envio de e-mails do Auth (aprovada em 15/12/2026)

Opção escolhida: "Padrão do Supabase por enquanto". Nesta fase só o responsável usa o sistema, para validação; o servidor de e-mail padrão do Supabase entrega apenas para membros da equipe do projeto, até 2 mensagens por hora. Antes de abrir o cadastro a outras pessoas, trocar para um Gmail dedicado com senha de app (SMTP próprio), configurado direto no painel do Supabase. Enquanto o SMTP padrão estiver ativo, os modelos de e-mail podem não aceitar personalização em projetos gratuitos ([changelog do Supabase](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)).

### P12 — Como publicar o banco e a função (aprovada em 15/12/2026)

Opção escolhida: "Workflow no GitHub Actions".

### D-73 — Workflow de publicação no Supabase

`.github/workflows/supabase-deploy.yml`, acionado só à mão (`workflow_dispatch`) e só na `main`. Usa o ambiente `producao` do GitHub, que guarda os três segredos (token de acesso, senha do banco e id do projeto) e exige aprovação do responsável a cada execução. Modo `simular` (padrão) mostra as migrations pendentes sem alterar nada; modo `aplicar` roda `supabase db push`, publica a função `delete-account` sem Docker (`--use-api`, com Verify JWT ligado pelo `config.jsonc`) e confere que a função responde 401 sem login. A CLI é a mesma versão fixada no `package-lock.json` (`npm ci --ignore-scripts`), e as actions são fixadas por commit, como em D-14. O workflow não envia seed nem altera o Auth, que é configurado no painel. Passo a passo em `docs/PUBLICACAO.md`.

### D-74 — Links de e-mail com o modelo padrão do Supabase

O painel do projeto não permite editar os modelos de e-mail sem SMTP próprio ("Set up custom SMTP to edit templates"), e o SMTP próprio ficou para depois (P11). O modelo padrão envia `{{ .ConfirmationURL }}`, que valida o link no próprio Supabase e volta ao app com um código PKCE (`?code=`), em vez do `token_hash` dos nossos modelos.

O app passou a aceitar os dois formatos em `features/auth/confirm.ts`:

- `token_hash`: como antes; funciona em qualquer navegador (volta a valer quando os modelos próprios forem ativados com o SMTP).
- `code`: trocado por sessão com `exchangeCodeForSession`. Só funciona no navegador em que o pedido foi feito, porque depende do cookie criado no pedido. Em outro navegador:
  - cadastro: o e-mail já foi confirmado pelo Supabase, então o login mostra "Seu e-mail foi confirmado. Entre com sua senha.";
  - nova senha: o login pede para abrir o link no mesmo navegador do pedido ou pedir um novo link. Nenhuma sessão é criada.

A recuperação de senha passou a usar o caminho próprio `/auth/confirm/recuperacao`, para o app saber o tipo do pedido quando recebe só o código. Os dois caminhos são aceitos pelo Supabase porque estão no mesmo endereço do Site URL (regra conferida no código do Supabase Auth, `IsRedirectURLValid`). Testes ponta a ponta simulam o link padrão (`/auth/v1/verify` com o mesmo token) nos quatro casos, mais o link já usado.

### D-75 — Permissões explícitas da API de dados

Causa do erro no painel em produção (15/12/2026): desde 30/05/2026 os projetos Supabase novos não concedem mais acesso automático às tabelas novas do schema `public` para os papéis da API ([changelog](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)). As migrations contavam com essa concessão automática, que o Supabase local ainda fazia; na nuvem, toda leitura do app voltava "permission denied" (42501). O erro foi reproduzido localmente desligando a concessão automática.

- Migration `20261215001200_explicit_grants.sql`: retira tudo de `anon`, `public` e `authenticated` e concede o mínimo. `authenticated` recebe leitura, inclusão, alteração e exclusão nas tabelas, exceto em `profiles`, onde só lê e altera, e apenas leitura nas views. `service_role` recebe o mesmo nas tabelas, por ser o papel administrativo usado por ferramentas e testes; o app nunca usa a chave secreta. `TRUNCATE`, `REFERENCES` e `TRIGGER` deixaram de ser concedidos.
- `supabase/config.jsonc`: `auto_expose_new_tables: false`, para o ambiente local se comportar como a nuvem.
- Teste pgTAP `15_api_grants`: confere as permissões exatas. Toda tabela ou view nova precisa de GRANT explícito na própria migration, senão o teste falha.
