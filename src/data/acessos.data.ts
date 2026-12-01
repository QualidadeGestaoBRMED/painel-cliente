import "server-only";

import { appDb } from "@/src/data/db";

// Banco próprio do painel. Três tabelas, criadas na primeira leitura:
//   painel_cliente_grupos         grupo do BR NET (`grupo_id`) → nome do grupo no snapshot do Pipefy;
//   painel_cliente_acessos        e-mail → grupo, com os nomes das unidades que ele vê (vazio = todas);
//   painel_cliente_notificacoes_lidas  o que cada e-mail já viu no sino.

export type GrupoCadastrado = { grupoId: string; grupoNome: string; atualizadoPor: string; atualizadoEm: string };

// `unidades` são os nomes das unidades no painel. Vazio: o grupo inteiro.
export type Acesso = {
  email: string;
  grupoId: string;
  unidades: string[];
  criadoPor: string;
  criadoEm: string;
};

let schema: Promise<void> | null = null;

function garantirSchema() {
  schema ??= appDb()
    .query(`
      create table if not exists painel_cliente_grupos (
        grupo_id text primary key,
        grupo_nome text not null,
        atualizado_por text not null,
        atualizado_em timestamptz not null default now()
      );
      create table if not exists painel_cliente_acessos (
        email text not null,
        grupo_id text not null references painel_cliente_grupos (grupo_id) on delete cascade,
        unidades text[] not null default '{}',
        criado_por text not null,
        criado_em timestamptz not null default now(),
        primary key (email, grupo_id)
      );
      create table if not exists painel_cliente_notificacoes_lidas (
        email text not null,
        notificacao_id text not null,
        lida_em timestamptz not null default now(),
        primary key (email, notificacao_id)
      );
    `)
    .then(() => undefined)
    .catch((error) => {
      schema = null;
      throw error;
    });
  return schema;
}

async function query<T extends object>(sql: string, params: unknown[] = []) {
  await garantirSchema();
  return (await appDb().query<T>(sql, params)).rows;
}

type GrupoLinha = { grupo_id: string; grupo_nome: string; atualizado_por: string; atualizado_em: Date };
const grupoDaLinha = (linha: GrupoLinha): GrupoCadastrado => ({
  grupoId: linha.grupo_id,
  grupoNome: linha.grupo_nome,
  atualizadoPor: linha.atualizado_por,
  atualizadoEm: linha.atualizado_em.toISOString(),
});

export async function listarGrupos(): Promise<GrupoCadastrado[]> {
  return (await query<GrupoLinha>("select * from painel_cliente_grupos order by grupo_nome")).map(grupoDaLinha);
}

export async function salvarGrupo(grupoId: string, grupoNome: string, por: string) {
  await query(
    `insert into painel_cliente_grupos (grupo_id, grupo_nome, atualizado_por) values ($1, $2, $3)
     on conflict (grupo_id) do update set grupo_nome = excluded.grupo_nome, atualizado_por = excluded.atualizado_por, atualizado_em = now()`,
    [grupoId, grupoNome, por],
  );
}

// Leva junto os acessos do grupo (on delete cascade).
export async function removerGrupo(grupoId: string) {
  await query("delete from painel_cliente_grupos where grupo_id = $1", [grupoId]);
}

type AcessoLinha = { email: string; grupo_id: string; unidades: string[]; criado_por: string; criado_em: Date };
const acessoDaLinha = (linha: AcessoLinha): Acesso => ({
  email: linha.email,
  grupoId: linha.grupo_id,
  unidades: linha.unidades,
  criadoPor: linha.criado_por,
  criadoEm: linha.criado_em.toISOString(),
});

export async function listarAcessos(): Promise<Acesso[]> {
  return (await query<AcessoLinha>("select * from painel_cliente_acessos order by email, grupo_id")).map(acessoDaLinha);
}

export async function acessosDoEmail(email: string): Promise<Acesso[]> {
  return (await query<AcessoLinha>("select * from painel_cliente_acessos where email = $1", [email])).map(acessoDaLinha);
}

export async function salvarAcesso(email: string, grupoId: string, unidades: string[], por: string) {
  await query(
    `insert into painel_cliente_acessos (email, grupo_id, unidades, criado_por) values ($1, $2, $3, $4)
     on conflict (email, grupo_id) do update set unidades = excluded.unidades, criado_por = excluded.criado_por, criado_em = now()`,
    [email, grupoId, unidades, por],
  );
}

export async function removerAcesso(email: string, grupoId: string) {
  await query("delete from painel_cliente_acessos where email = $1 and grupo_id = $2", [email, grupoId]);
}

export async function notificacoesLidas(email: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const linhas = await query<{ notificacao_id: string }>(
    "select notificacao_id from painel_cliente_notificacoes_lidas where email = $1 and notificacao_id = any($2::text[])",
    [email, ids],
  );
  return new Set(linhas.map((linha) => linha.notificacao_id));
}

export async function marcarNotificacoesLidas(email: string, ids: string[]) {
  if (ids.length === 0) return;
  await query(
    `insert into painel_cliente_notificacoes_lidas (email, notificacao_id)
     select $1, unnest($2::text[]) on conflict do nothing`,
    [email, ids],
  );
}
