# painel-cliente

Painel do cliente NR-01: acompanhamento das AEPs de cada grupo, unidade por unidade, e a área
administrativa da BR MED (grupos, acessos, auditoria dos dados, usuários e regras do sistema).
Next.js 16, React 19, Tailwind 3.

Não depende do backend da Jornada. Lê duas fontes, sempre no servidor:

| Fonte | O que vem dela |
|---|---|
| **Snapshot do Pipefy**, gravado pelo `painel-copsoq` no Neon (só leitura) | Cards pai (unidade), filhos (serviço) e netos (pesquisa): fases, campos e anexos |
| **API do COPSOQ** | Status de cada avaliação, criação e quórum atingido, quórum ao vivo por GHE, participantes (contatos mascarados) |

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
    pipefy/       interface FontePipefy (index.ts) e a implementação sobre o snapshot (snapshot.ts)
    copsoq/       interface FonteCopsoq (index.ts) e o cliente da API (api.ts)
  infra/db.ts     pools do Postgres (banco do painel e Neon do snapshot)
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

| Perfil | Quem é | Vê e faz |
|---|---|---|
| `super_admin` | `ALLOWED_EMAILS_NR_01` (sempre) e quem for cadastrado com esse perfil | Tudo, mais **Usuários** e **Regras do sistema** |
| `customer` | Equipe da BR MED cadastrada em Usuários | Painel de qualquer grupo cadastrado, **Grupos e acessos** e **Auditoria** |
| `client` | E-mail com acesso a algum grupo (Grupos e acessos) | Só o próprio painel, nas unidades em que foi cadastrado (nenhuma marcada = todas) |

O login é Google; entra quem tem perfil. O recorte por grupo e unidade é feito no servidor: o navegador nunca
recebe unidade fora do acesso, e as rotas que recebem o id de uma pesquisa conferem se ela é de uma unidade visível.

## Telas

| Rota | Quem | O que é |
|---|---|---|
| `/` | todos | Painel do cliente: indicadores, matriz de etapas, pendências, detalhe da unidade, sino de quórum atingido |
| `/admin/auditoria` | super_admin, customer | Erros, pendências de dados e cards de teste por grupo e unidade, com o card onde corrigir; exporta CSV |
| `/admin/grupos` | super_admin, customer | Liga `grupo_id` do BR NET a um grupo do snapshot e cadastra quem vê o quê |
| `/admin/usuarios` | super_admin | Quem é super_admin ou customer |
| `/admin/regras` | super_admin | Solicitantes de teste, janela do sino, alertas da auditoria |

## Rodar

```bash
cp .env.example .env.local   # preencher
npm install
npm run db:migrate           # cria ou atualiza as tabelas do banco do painel
npm run dev                  # http://localhost:3000
```

Em dev, o banco do painel pode ser um container:
`docker run -d --name painel-mvp-db -p 5499:5432 -e POSTGRES_PASSWORD=mvp -e POSTGRES_DB=painel postgres:17`.

## Variáveis

| Variável | Para quê |
|---|---|
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `NEXTAUTH_URL` | Login Google |
| `DATABASE_URL` | Banco do painel |
| `SNAPSHOT_DATABASE_URL` | Neon do painel-copsoq, só leitura |
| `BASE_URL_API_NR_01`, `API_KEY_NR_01` | API do COPSOQ (escopos `assessments:read` e `participants:read`) |
| `ALLOWED_EMAILS_NR_01` | Super admins de partida, separados por vírgula |
| `NEXT_PUBLIC_BRNET_URL` | Opcional: link "Voltar ao BR NET" no topo |

## Verificar

```bash
npm run typecheck
npm test
npm run build
```
