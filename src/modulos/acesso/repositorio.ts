import "server-only";

import { db } from "@/src/infra/db";
import type { PerfilDaEquipe, PerfilDoCliente } from "@/src/modulos/acesso/perfis";

// Tabelas do banco do painel ligadas a acesso (nomes em inglês desde migrations/0008):
//   groups         grupos do BR NET (`group_id`) liberados no painel, com o nome do grupo;
//   client_access  e-mail de cliente → grupo, com o perfil do cliente (`role`) e as empresas
//                  (`company_ids`, empresa_id do BR NET) que ele vê (vazio = todas);
//   staff_users    equipe BR MED: perfil (`role`) e escopos personalizados (`permissions`, null = os do perfil).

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

type GrupoLinha = { group_id: string; group_name: string; released_by: string; released_at: Date };
const grupoDaLinha = (linha: GrupoLinha): GrupoCadastrado => ({
  grupoId: linha.group_id,
  grupoNome: linha.group_name,
  atualizadoPor: linha.released_by,
  atualizadoEm: linha.released_at.toISOString(),
});

export async function listarGrupos(): Promise<GrupoCadastrado[]> {
  return (await query<GrupoLinha>("select * from groups order by group_name")).map(grupoDaLinha);
}

export async function salvarGrupo(grupoId: string, grupoNome: string, por: string) {
  await query(
    `insert into groups (group_id, group_name, released_by) values ($1, $2, $3)
     on conflict (group_id) do update set group_name = excluded.group_name, released_by = excluded.released_by, released_at = now()`,
    [grupoId, grupoNome, por],
  );
}

// Leva junto os acessos do grupo (on delete cascade).
export async function removerGrupo(grupoId: string) {
  await query("delete from groups where group_id = $1", [grupoId]);
}

type AcessoLinha = { email: string; group_id: string; role: PerfilDoCliente; company_ids: string[]; updated_by: string; updated_at: Date };
const acessoDaLinha = (linha: AcessoLinha): Acesso => ({
  email: linha.email,
  grupoId: linha.group_id,
  perfil: linha.role,
  empresas: linha.company_ids,
  criadoPor: linha.updated_by,
  criadoEm: linha.updated_at.toISOString(),
});

export async function listarAcessos(): Promise<Acesso[]> {
  return (await query<AcessoLinha>("select * from client_access order by email, group_id")).map(acessoDaLinha);
}

// Último login de cada e-mail, da trilha de auditoria (`login.entrou`). Quem nunca entrou fica de fora.
export async function ultimosLogins(emails: string[]): Promise<Record<string, string>> {
  if (emails.length === 0) return {};
  const linhas = await query<{ email: string; em: Date }>(
    `select actor_email as email, max(occurred_at) as em from audit_events
      where action = 'login.entrou' and actor_email = any($1::text[]) group by actor_email`,
    [emails],
  );
  return Object.fromEntries(linhas.map((linha) => [linha.email, linha.em.toISOString()]));
}

export async function acessosDoEmail(email: string): Promise<Acesso[]> {
  return (await query<AcessoLinha>("select * from client_access where email = $1", [email])).map(acessoDaLinha);
}

export async function salvarAcesso(email: string, grupoId: string, perfil: PerfilDoCliente, empresas: string[], por: string) {
  await query(
    `insert into client_access (email, group_id, role, company_ids, updated_by) values ($1, $2, $3, $4, $5)
     on conflict (email, group_id) do update
       set role = excluded.role, company_ids = excluded.company_ids, updated_by = excluded.updated_by, updated_at = now()`,
    [email, grupoId, perfil, empresas, por],
  );
}

export async function acessoDe(email: string, grupoId: string): Promise<Acesso | null> {
  const [linha] = await query<AcessoLinha>("select * from client_access where email = $1 and group_id = $2", [email, grupoId]);
  return linha ? acessoDaLinha(linha) : null;
}

export async function removerAcesso(email: string, grupoId: string) {
  await query("delete from client_access where email = $1 and group_id = $2", [email, grupoId]);
}

type UsuarioLinha = { email: string; role: PerfilDaEquipe; permissions: string[] | null; updated_by: string; updated_at: Date };
const usuarioDaLinha = (linha: UsuarioLinha): UsuarioInterno => ({
  email: linha.email,
  perfil: linha.role,
  permissoes: linha.permissions,
  criadoPor: linha.updated_by,
  criadoEm: linha.updated_at.toISOString(),
});

export async function listarUsuarios(): Promise<UsuarioInterno[]> {
  return (await query<UsuarioLinha>("select * from staff_users order by role, email")).map(usuarioDaLinha);
}

export async function usuarioCadastrado(email: string): Promise<UsuarioInterno | null> {
  const [linha] = await query<UsuarioLinha>("select * from staff_users where email = $1", [email]);
  return linha ? usuarioDaLinha(linha) : null;
}

export async function salvarUsuario(email: string, perfil: PerfilDaEquipe, permissoes: string[] | null, por: string) {
  await query(
    `insert into staff_users (email, role, permissions, updated_by) values ($1, $2, $3, $4)
     on conflict (email) do update
       set role = excluded.role, permissions = excluded.permissions, updated_by = excluded.updated_by, updated_at = now()`,
    [email, perfil, permissoes, por],
  );
}

export async function removerUsuario(email: string) {
  await query("delete from staff_users where email = $1", [email]);
}
