# painel-nr01-cliente-front

Painel do cliente NR-01 (acompanhamento das AEPs), separado do painel interno
(`painel-copsoq`). Next.js 16, React 19, Tailwind 3.

O navegador só fala com as rotas `/api/*` deste projeto; as chamadas à Jornada
são feitas no servidor, com as chaves fora do navegador.

## De onde vem cada dado

| Tela | Fonte | Onde no código |
|---|---|---|
| Home, matriz de etapas, pendências, detalhe da unidade | **Jornada** (`painel-nr01-cliente-back`): `GET /v1/groups/{id}/dashboard`, que já devolve o `ClientePainel` pronto | `src/lib/jornada-api.ts`, `src/app/api/painel/route.ts` |
| Aba Participantes, lembrar participantes | **Jornada**: `/v1/campaigns/{id}/participants` e `/reminders` (a Jornada repassa ao COPSOQ) | `src/core/repositories/*-remote.repository.ts`, `src/app/api/participantes/**` |
| Solicitar avaliação | lista de unidades vem do painel da Jornada; o envio ainda não grava | `src/app/solicitar` |
| Painel operacional (`/operacional`) | **Jornada**: `GET /v1/staff/overview` (todos os grupos, com as unidades da home de cada cliente, na mesma matriz do cliente agrupada por grupo) e a fila `/v1/staff/requests`, também agrupada por grupo (aprovar/recusar); abrir uma unidade mostra as visitas da demanda para a ST sugerir datas, marcar como realizada e adicionar outra visita | `src/app/operacional`, `src/components/operacional`, `src/app/api/operacional/**` |

Não há Pipefy nem banco neste projeto. A trilha de alterações em participantes, que no
painel interno ia para o Neon, por enquanto vai só para o log do servidor
(`src/data/participante-audit.data.ts`) até virar evento na Jornada.

## Acesso

Até o login do BR NET (última fase da Jornada), o painel exige o login Google
`@grupobrmed.com.br`, e o grupo vem da URL (`/?grupo=<id do grupo>`), escolhido na faixa
"Pré-visualização interna". Operar participantes exige o e-mail em `ALLOWED_EMAILS_NR_01`.

Quem está em `ALLOWED_EMAILS_NR_01` é o operacional: entra em `/operacional` (abrir `/` sem grupo
leva para lá), vê todos os grupos e a fila de solicitações, e abre a tela de qualquer grupo em
"Ver como cliente" (`/?grupo=<id>`), com o caminho de volta na faixa do topo.

## Rodar

```bash
cp .env.example .env.local   # preencher
npm install
npm run dev                  # http://localhost:3000/?grupo=<id>
```

Com o back rodando localmente (`docker compose up` em `../painel-nr01-cliente-back`), use
`JORNADA_API_URL=http://localhost:8100` (porta do `docker compose` do back; chave de dev `dev-key`).

## Variáveis

| Variável | Para quê |
|---|---|
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `NEXTAUTH_URL` | login interno |
| `ALLOWED_EMAILS_NR_01` | quem opera participantes |
| `JORNADA_API_URL`, `JORNADA_API_KEY` | back: painel do grupo, participantes e reenvio |
| `NEXT_PUBLIC_BRNET_URL` | link de volta ao BR NET |

## Verificar

```bash
npm run typecheck
npm test
npm run build
```
