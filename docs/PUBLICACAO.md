# Publicação — Finanças do Noia

Passo a passo para publicar e atualizar o app em produção (Fase 13). Nenhum segredo é escrito neste repositório: os valores ficam só nos painéis do GitHub, do Supabase e da Vercel.

## 1. Ambiente "producao" no GitHub (uma vez)

O workflow **Publicar no Supabase** (`.github/workflows/supabase-deploy.yml`) lê os segredos de um ambiente do GitHub chamado `producao`. O ambiente exige a sua aprovação a cada execução e só aceita a branch `main`.

1. No repositório, abra **Settings → Environments → New environment**, digite `producao` e clique em **Configure environment**.
2. Em **Deployment protection rules**, marque **Required reviewers**, adicione o seu usuário e clique em **Save protection rules**. Deixe "Prevent self-review" desmarcado, senão você não consegue aprovar a própria execução.
3. Em **Deployment branches and tags**, escolha **Selected branches and tags**, clique em **Add deployment branch or tag rule** e digite `main`.
4. Em **Environment secrets**, clique em **Add environment secret** três vezes:

| Nome                    | Onde pegar o valor                                                                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_PROJECT_REF`  | Painel do Supabase → **Project Settings → General → Project ID** (20 letras minúsculas).                                                                                                     |
| `SUPABASE_ACCESS_TOKEN` | Painel do Supabase → avatar → **Account preferences → Access Tokens → Generate new token**. Nome sugerido: `github-financas-do-noia`. Copie e cole direto no GitHub; ele só aparece uma vez. |
| `SUPABASE_DB_PASSWORD`  | A senha do banco definida ao criar o projeto. Se não souber, **Project Settings → Database → Reset database password** e cole a nova direto no GitHub. O app não usa essa senha.             |

Nunca cole esses valores no chat, em arquivos do repositório ou em issues.

## 2. Rodar o workflow

1. Na aba **Actions**, escolha **Publicar no Supabase → Run workflow**.
2. Deixe a branch `main` e o modo `simular`, e clique em **Run workflow**.
3. A execução pede aprovação: clique em **Review deployments**, marque `producao` e **Approve and deploy**.
4. Confira no passo "Simular as migrations" a lista de migrations que seriam aplicadas.
5. Se a lista estiver certa, rode de novo com o modo `aplicar`. Esse modo aplica as migrations novas, publica a função `delete-account` e confere que ela responde 401 a quem chama sem login.

O workflow nunca envia dados de exemplo (seed) e não altera as configurações de Auth do projeto; essas ficam no painel (passo 3).

Para versões futuras, basta repetir o passo 2 depois do merge: só as migrations novas são aplicadas.

## 3. Auth no painel do Supabase (uma vez)

Menu **Authentication**:

- **URL Configuration:** Site URL `https://financas-do-noia.vercel.app`; em Redirect URLs, `https://financas-do-noia.vercel.app/auth/confirm`.
- **Sign In / Providers → Email:** Confirm email e Secure email change ligados; senha mínima 8; cadastro de novos usuários ligado; login anônimo desligado.
- **Sessions:** Access token expiry time `600`.
- **Emails → Templates:** sem SMTP próprio, o painel não permite editar; o app aceita o link padrão (D-74). Quando o SMTP próprio for configurado (P11), aplicar os modelos de `supabase/templates/` com os assuntos de `supabase/config.jsonc`.

## 4. Vercel

Projeto `financas-do-noia` importado do GitHub, com as variáveis `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `SITE_URL` só no ambiente Production. Cada merge na `main` publica uma nova versão automaticamente. A chave secreta e a senha do banco nunca vão para a Vercel.
