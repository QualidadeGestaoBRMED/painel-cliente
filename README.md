# painel-cliente

Painel do cliente NR-01: acompanhamento das AEPs de cada grupo, unidade por unidade, e a área
administrativa da BR MED (grupos, acessos, auditoria dos dados, usuários e regras do sistema).
Next.js 16, React 19, Tailwind 3.

Não depende do backend da Jornada. Lê duas fontes, sempre no servidor:

| Fonte | O que vem dela |
|---|---|
| **Snapshot do Pipefy**, gravado pelo `painel-copsoq` no mesmo banco (`DATABASE_URL`; só leitura) | Cards pai (unidade), filhos (serviço) e netos (pesquisa): fases, campos e anexos |
| **API do Pipefy** (`PIPEFY_TOKEN`), com cache no banco | Empresa do BR NET de cada card pai: o campo "[New] Informar a empresa (BR NET)" aponta para um registro da tabela "DB - BR NET", com `group_id` e `empresa_id` |
| **API do COPSOQ** | Status de cada avaliação, criação e quórum atingido, quórum ao vivo por GHE (única fonte de quórum do painel, com 1 minuto de cache), participantes (contatos mascarados) |

As regras de cada etapa e o que as fontes não trazem estão em
[docs/lacunas-do-snapshot.md](docs/lacunas-do-snapshot.md).

## Estrutura

```
src/
  app/            rotas do Next: páginas e /api. Finas: conferem permissão e chamam um módulo.
  modulos/
    acesso/       perfis, quem vê o quê, sessão nas rotas, repositório de grupos/acessos/usuários
    painel/       jornada do cliente: dominio/ (regras puras), servidor.ts, tela/ (componentes)
    auditoria/    achados sobre os dados: dominio.ts (regras puras), servidor.ts, tela/
    admin/        área administrativa: shell, grupos e acessos, usuários, regras
    regras/       regras do sistema (parâmetros) e seus padrões
  fontes/
    pipefy/       interface FontePipefy (index.ts): snapshot.ts (fases e campos) e empresas.ts + api.ts
                  (empresa do BR NET pela API do Pipefy, guardada em brnet_companies)
    copsoq/       interface FonteCopsoq (index.ts) e o cliente da API (api.ts)
  sync/           cópia do sync do snapshot do painel-copsoq (npm run sync), com array_value, filled_at,
                  lastTimeIn e deleted_at; só roda em banco local por enquanto
  infra/db.ts     conexão com o banco (DATABASE_URL)
  compartilhado/  ui, normalização de texto, rate limit
migrations/       SQL versionado do banco do painel (npm run db:migrate)
```

Regras de convivência:

- **Regra de negócio é pura**, sem IO, em `modulos/*/dominio`, com teste ao lado (`*.test.ts`).
- **Quem lê fonte ou banco é `servidor.ts` ou `repositorio.ts`** do módulo, sempre `server-only`.
- **Módulo usa fonte pela interface** (`@/src/fontes/pipefy`, `@/src/fontes/copsoq`), nunca a implementação.
  Outra fonte (a Jornada, quando ficar pronta) entra implementando a mesma interface.
- **Rota de API usa `comSessao` ou `comPermissao`** (`modulos/acesso/rotas.ts`). Página do admin usa
  `exigirPermissao`. O perfil é lido do banco a cada chamada.
- **O painel e a auditoria leem a mesma análise** (`analisarGrupo`, em `modulos/painel/dominio/montagem.ts`),
  para nunca discordarem.
- **Mudança no banco é migration nova** em `migrations/`, nunca alteração de uma já aplicada.

## Perfis

| Perfil | Quem é | Escopos padrão |
|---|---|---|
| Super admin | Só quem está em `ALLOWED_EMAILS_NR_01`; não se cadastra pela tela | Todos, inclusive **Regras do sistema**; é o único que personaliza os escopos de cada pessoa. No painel, escolhe qualquer grupo do BR NET com NR-01, liberado ou não, sem cadastro |
| Coordenador de Contas | Equipe BR MED cadastrada em Usuários | Ver o painel dos clientes e a auditoria, adicionar e remover clientes, liberar e excluir grupos, cadastrar Membros BR MED |
| Membro BR MED | Equipe BR MED cadastrada em Usuários | Ver o painel dos clientes e a auditoria, adicionar clientes (não remove) |
| Ponto focal Cliente | Acesso a um grupo com esse perfil | Só o próprio painel; é quem vai receber os recursos exclusivos do cliente |
| Membro Cliente | Acesso a um grupo com esse perfil | Só o próprio painel |

Os escopos ficam em `src/modulos/acesso/perfis.ts` (`ESCOPOS`, `ESCOPOS_DO_PERFIL`). O super admin pode marcar e
desmarcar escopos por pessoa da equipe (`staff_users.permissions`; vazio = os do perfil), menos as
regras do sistema, que não se concedem. Cliente vê só as unidades em que foi cadastrado (`empresa_id` do BR NET;
nenhuma marcada = todas).

O login é Google; entra quem tem perfil. O recorte por grupo e unidade é feito no servidor: o navegador nunca
recebe unidade fora do acesso, e as rotas que recebem o id de uma pesquisa conferem se ela é de uma unidade visível.

## Telas

| Rota | Quem | O que é |
|---|---|---|
| `/` | todos | Painel do cliente: indicadores, matriz de etapas, pendências, detalhe da unidade, sino de quórum atingido |
| `/admin/auditoria` | escopo Ver a auditoria | Erros e pendências de dados por grupo e unidade, com o card onde corrigir; exporta CSV |
| `/admin/grupos` | escopos de clientes ou de grupos (cada ação pede o seu) | No molde do Django admin: lista de acessos (busca e filtro por grupo) e de grupos liberados; cada registro abre um formulário para alterar ou excluir. Liberar um grupo mostra antes a lista de verificação (as pendências da auditoria daquele grupo) e só libera com todos os itens marcados; o servidor confere de novo |
| `/admin/usuarios` | escopos de equipe | Cadastra Coordenadores e Membros BR MED; o super admin marca os escopos de cada um. Mostra a tabela do que cada perfil pode |
| `/admin/regras` | só super admin | Janela do sino e alertas da auditoria |

## Rodar

```bash
cp .env.example .env.local   # preencher
npm install
npm run db:migrate           # cria ou atualiza as tabelas do banco do painel
npm run dev                  # http://localhost:3000
```

A primeira leitura consulta no Pipefy a empresa de todos os cards pai NR-01 (cerca de 750, uns 35 s) e
guarda no banco; depois, só os cards novos e, uma vez por dia, a releitura.

Em dev, use uma cópia local do staging num container Postgres 17:

```bash
docker run -d --name painel-mvp-db -p 5499:5432 -e POSTGRES_PASSWORD=mvp postgres:17
# URL direta do Neon de staging (sem "-pooler" no host)
docker exec -e URL="$STAGING_URL" painel-mvp-db sh -c 'pg_dump "$URL" -Fc --no-owner --no-acl -f /tmp/staging.dump'
docker exec painel-mvp-db createdb -U postgres painel_dev
docker exec painel-mvp-db pg_restore -U postgres -d painel_dev --no-owner --no-acl /tmp/staging.dump
docker exec painel-mvp-db rm /tmp/staging.dump
# .env.local: DATABASE_URL=postgresql://postgres:mvp@localhost:5499/painel_dev
```

## Sync do snapshot (dev)

`src/sync/` é uma cópia do `npm run sync` do painel-copsoq: lê os pipes SST e COPSOQ no Pipefy e grava as
tabelas `dashboard_*` do `DATABASE_URL`. Em relação ao original, guarda também:

- `array_value`, `filled_at` e `updated_at` de cada campo (em `fields_json`) e `lastTimeIn` das fases;
- `deleted_at` nos cards que o Pipefy não encontra mais (o Pipefy responde PERMISSION_DENIED para card
  excluído), em vez de deixá-los na tabela; o painel ignora esses cards.

```bash
npm run sync                # incremental
npm run sync -- --full      # repagina também a fase ARQUIVO
npm run sync -- --fresh     # ignora o cache e rebusca todo card (~1h)
```

Só grava em banco local: em produção o snapshot ainda é do painel-copsoq, e os dois gravando as mesmas
tabelas se sobrescreveriam. Para outro banco, `SYNC_BANCO_REMOTO=permitir`. As mudanças no banco são
aditivas (chaves novas no JSON e a coluna opcional `deleted_at`), então o sync do painel-copsoq continua
funcionando sobre o mesmo banco.

## Variáveis

| Variável | Para quê |
|---|---|
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `NEXTAUTH_URL` | Login Google |
| `DATABASE_URL` | Banco do painel-copsoq: o snapshot (`dashboard_*`, só leitura) e as tabelas deste painel (`groups`, `client_access`, `staff_users`, `settings`, `read_notifications`, `brnet_companies`, `card_companies`, `schema_migrations`), com nomes em inglês |
| `BASE_URL_API_NR_01`, `API_KEY_NR_01` | API do COPSOQ (escopos `assessments:read` e `participants:read`) |
| `PIPEFY_TOKEN` | API do Pipefy, só leitura: empresa do BR NET de cada card pai |
| `ALLOWED_EMAILS_NR_01` | Super admins, separados por vírgula (os únicos) |
| `NEXT_PUBLIC_BRNET_URL` | Opcional: link "Voltar ao BR NET" no topo |

## Verificar

```bash
npm run typecheck
npm test
npm run build
```
