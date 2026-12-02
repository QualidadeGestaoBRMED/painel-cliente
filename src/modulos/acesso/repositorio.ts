import "server-only";

import { db } from "@/src/infra/db";
import type { PerfilDaEquipe, PerfilDoCliente } from "@/src/modulos/acesso/perfis";

// Tabelas do banco do painel ligadas a acesso (migrations/0001, 0002 e 0007):
//   painel_cliente_grupos    grupos do BR NET (`grupo_id`) liberados no painel, com o nome do grupo;
//   painel_cliente_acessos   e-mail de cliente → grupo, com o perfil do cliente e as empresas (empresa_id
//                            do BR NET) que ele vê (vazio = todas);
//   painel_cliente_usuarios  equipe BR MED: perfil e escopos personalizados (null = os do perfil).

export type GrupoCadastrado = { grupoId: string; grupoNome: string; atualizadoPor: string; atualizadoEm: string };

export type Acesso = {
  email: string;
  grupoId: string;
  perfil: PerfilDoCliente;
  empresas: string[];
  criadoPor: string;
  criadoEm: string;
};

export type UsuarioInterno = { email: string; perfil: PerfilDaEquipe; permissoes: string[] | null; criadoPor: string; criadoEm: string };

async function query<T extends object>(sql: string, params: unknown[] = []) {
  return (await db().query<T>(sql, params)).rows;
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

type AcessoLinha = { email: string; grupo_id: string; perfil: PerfilDoCliente; empresas: string[]; criado_por: string; criado_em: Date };
const acessoDaLinha = (linha: AcessoLinha): Acesso => ({
  email: linha.email,
  grupoId: linha.grupo_id,
  perfil: linha.perfil,
  empresas: linha.empresas,
  criadoPor: linha.criado_por,
  criadoEm: linha.criado_em.toISOString(),
});

export async function listarAcessos(): Promise<Acesso[]> {
  return (await query<AcessoLinha>("select * from painel_cliente_acessos order by email, grupo_id")).map(acessoDaLinha);
}

export async function acessosDoEmail(email: string): Promise<Acesso[]> {
  return (await query<AcessoLinha>("select * from painel_cliente_acessos where email = $1", [email])).map(acessoDaLinha);
}

export async function salvarAcesso(email: string, grupoId: string, perfil: PerfilDoCliente, empresas: string[], por: string) {
  await query(
    `insert into painel_cliente_acessos (email, grupo_id, perfil, empresas, criado_por) values ($1, $2, $3, $4, $5)
     on conflict (email, grupo_id) do update
       set perfil = excluded.perfil, empresas = excluded.empresas, criado_por = excluded.criado_por, criado_em = now()`,
    [email, grupoId, perfil, empresas, por],
  );
}

export async function acessoDe(email: string, grupoId: string): Promise<Acesso | null> {
  const [linha] = await query<AcessoLinha>("select * from painel_cliente_acessos where email = $1 and grupo_id = $2", [email, grupoId]);
  return linha ? acessoDaLinha(linha) : null;
}

export async function removerAcesso(email: string, grupoId: string) {
  await query("delete from painel_cliente_acessos where email = $1 and grupo_id = $2", [email, grupoId]);
}

type UsuarioLinha = { email: string; perfil: PerfilDaEquipe; permissoes: string[] | null; criado_por: string; criado_em: Date };
const usuarioDaLinha = (linha: UsuarioLinha): UsuarioInterno => ({
  email: linha.email,
  perfil: linha.perfil,
  permissoes: linha.permissoes,
  criadoPor: linha.criado_por,
  criadoEm: linha.criado_em.toISOString(),
});

export async function listarUsuarios(): Promise<UsuarioInterno[]> {
  return (await query<UsuarioLinha>("select * from painel_cliente_usuarios order by perfil, email")).map(usuarioDaLinha);
}

export async function usuarioCadastrado(email: string): Promise<UsuarioInterno | null> {
  const [linha] = await query<UsuarioLinha>("select * from painel_cliente_usuarios where email = $1", [email]);
  return linha ? usuarioDaLinha(linha) : null;
}

export async function salvarUsuario(email: string, perfil: PerfilDaEquipe, permissoes: string[] | null, por: string) {
  await query(
    `insert into painel_cliente_usuarios (email, perfil, permissoes, criado_por) values ($1, $2, $3, $4)
     on conflict (email) do update
       set perfil = excluded.perfil, permissoes = excluded.permissoes, criado_por = excluded.criado_por, criado_em = now()`,
    [email, perfil, permissoes, por],
  );
}

export async function removerUsuario(email: string) {
  await query("delete from painel_cliente_usuarios where email = $1", [email]);
}
