# painel-nr01-cliente-front

Painel do cliente NR-01: acompanhamento das AEPs de cada grupo, unidade por unidade.
Next.js 16, React 19, Tailwind 3.

Este MVP não depende do backend (Jornada) nem do operacional. Ele lê duas fontes, sempre no servidor:

| Fonte | O que vem dela | Onde no código |
|---|---|---|
| **Snapshot do Pipefy**, gravado pelo `painel-copsoq` no Neon a cada 30 min (só leitura) | Unidades, etapas, datas, quórum guardado, indicadores do topo | `src/data/snapshot.data.ts`, `src/core/services/cliente-painel.service.ts` |
| **API do COPSOQ** | Status de cada avaliação, data do envio e do quórum atingido, quórum ao vivo por GHE, participantes (com contatos mascarados), último envio | `src/lib/copsoq-api.ts` |

A unidade é o card pai; cada serviço (AEP, AET, Mapeamento) é um card filho, e a pesquisa COPSOQ é o neto.
As regras de cada etapa (visita, questionário, elaboração, entrega) leem a fase, os campos e os anexos do
card filho e o status da avaliação no COPSOQ: `src/core/services/aep-fatos.service.ts`. As regras e o que
o snapshot não traz estão em [docs/lacunas-do-snapshot.md](docs/lacunas-do-snapshot.md).

## Telas

| Rota | O que é |
|---|---|
| `/` | Painel do cliente: indicadores, matriz de etapas, pendências, detalhe da unidade (rastreio, quórum, participantes só de leitura, informativo para imprimir) e o sino de notificações |
| `/admin` | Aba Admin: liga cada `grupo_id` do BR NET a um grupo do snapshot e define quem vê o quê |

## Acesso

- **Login:** Google. Entra quem é admin ou tem acesso cadastrado na aba Admin; os outros e-mails são recusados.
- **Admin:** os e-mails de `ALLOWED_EMAILS_NR_01` (a mesma lista do painel-copsoq). Vê todos os grupos cadastrados e entra em `/admin`.
- **Cliente:** vê só os grupos em que foi cadastrado. Em cada grupo, vê só as unidades marcadas (nenhuma marcada = o grupo inteiro).
  O recorte é feito no servidor: o navegador nunca recebe unidade fora do acesso. As rotas que recebem o id de uma pesquisa
  conferem se ela é de uma unidade visível antes de ir ao COPSOQ.

O snapshot não guarda o `grupo_id` do BR NET, só o nome do grupo. Por isso a aba Admin liga os dois uma vez por grupo.
O COPSOQ sugere o par a partir das avaliações do grupo.

## Notificações

O sino do topo avisa quando uma pesquisa das unidades visíveis atinge o quórum. A data vem do COPSOQ
(`quorum_reached_at`); para pesquisas que o COPSOQ não lista pelo grupo, vem do fim da coleta no snapshot. Só entram
os quóruns dos últimos 30 dias. Abrir o sino marca os avisos como lidos (`painel_cliente_notificacoes_lidas`).

## Banco

`DATABASE_URL` é o banco deste painel. As tabelas (`painel_cliente_grupos`, `painel_cliente_acessos`,
`painel_cliente_notificacoes_lidas`) são criadas na primeira leitura. `SNAPSHOT_DATABASE_URL` é o Neon do
painel-copsoq, do qual só se lê. Se ficar vazio, o snapshot é lido do `DATABASE_URL`.

## Rodar

```bash
cp .env.example .env.local   # preencher
npm install
npm run dev                  # http://localhost:3000
```

## Variáveis

| Variável | Para quê |
|---|---|
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `NEXTAUTH_URL` | Login Google |
| `DATABASE_URL` | Banco do painel (acessos e notificações lidas) |
| `SNAPSHOT_DATABASE_URL` | Neon do painel-copsoq, só leitura |
| `BASE_URL_API_NR_01`, `API_KEY_NR_01` | API do COPSOQ (escopos `assessments:read` e `participants:read`) |
| `ALLOWED_EMAILS_NR_01` | Admins, separados por vírgula |
| `NEXT_PUBLIC_BRNET_URL` | Opcional: link "Voltar ao BR NET" no topo |

## Verificar

```bash
npm run typecheck
npm test
npm run build
```
