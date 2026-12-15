# Finanças do Noia

Seu dinheiro sob controle.

Aplicativo de controle financeiro pessoal, multiusuário, com os dados de cada pessoa isolados no banco por Row Level Security.

## Requisitos

- Node.js 22 (ver `.nvmrc`)
- npm 10
- Docker (somente para o Supabase local)

## Primeiros passos

```bash
npm ci
npm run supabase:start       # sobe o Supabase local (Docker) e aplica as migrations
npx supabase status          # mostra a URL da API e a chave publicável locais
cp .env.example .env.local   # preencha SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e SITE_URL
npm run dev                  # http://localhost:3000
```

Os e-mails locais (confirmação de cadastro, recuperação de senha) aparecem no Mailpit, em http://127.0.0.1:54324.

Nunca versione o `.env.local` nem cole chaves no chat ou em issues.

## Comandos

| Comando                  | O que faz                                    |
| ------------------------ | -------------------------------------------- |
| `npm run dev`            | Servidor de desenvolvimento                  |
| `npm run build`          | Build de produção                            |
| `npm run start`          | Sobe o build de produção                     |
| `npm run check`          | Tipos + lint + formatação + testes unitários |
| `npm run test:e2e`       | Testes ponta a ponta (Playwright)            |
| `npm run supabase:start` | Sobe o Supabase local (requer Docker)        |
| `npm run supabase:stop`  | Para o Supabase local                        |

Para os testes ponta a ponta, instale o navegador uma vez com `npx playwright install chromium`.

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md): arquitetura e configuração
- [docs/DECISOES.md](docs/DECISOES.md): registro de decisões
- [docs/STATUS.md](docs/STATUS.md): o que está pronto e o que falta
