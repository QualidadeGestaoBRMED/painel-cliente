import "server-only";

import { cache } from "react";

import type { Perfil } from "@/src/modulos/acesso/perfis";
import { pode } from "@/src/modulos/acesso/perfis";
import { acessosDoEmail, listarGrupos, perfilCadastrado } from "@/src/modulos/acesso/repositorio";

// Super admins: só os de ALLOWED_EMAILS_NR_01 (a mesma lista do painel-copsoq). Não se cadastram pela
// tela, e valem mesmo com o banco vazio, para alguém conseguir entrar e cadastrar os demais.
export function superAdminDoEnv(email: string): boolean {
  return (process.env.ALLOWED_EMAILS_NR_01 ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

// Perfil do e-mail: super_admin (env) > member ou customer (banco) > client (tem acesso a algum grupo).
// Sem nenhum, null: não entra.
export const perfilDe = cache(async (email: string | null | undefined): Promise<Perfil | null> => {
  const alvo = String(email ?? "").trim().toLowerCase();
  if (!alvo) return null;
  if (superAdminDoEnv(alvo)) return "super_admin";
  const cadastrado = await perfilCadastrado(alvo);
  if (cadastrado) return cadastrado;
  return (await acessosDoEmail(alvo)).length > 0 ? "client" : null;
});

// Um grupo que o e-mail pode ver. `empresas` (empresa_id do BR NET) vazio: todas as unidades do grupo.
export type Escopo = { grupoId: string; grupoNome: string; empresas: string[] };

// Super admin e customer veem todos os grupos cadastrados; o client, só os dele.
export const escopoDe = cache(async (email: string): Promise<Escopo[]> => {
  const grupos = await listarGrupos();
  if (pode(await perfilDe(email), "ver_todos_os_grupos")) {
    return grupos.map(({ grupoId, grupoNome }) => ({ grupoId, grupoNome, empresas: [] }));
  }
  const porId = new Map(grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));
  return (await acessosDoEmail(email.toLowerCase())).flatMap(({ grupoId, empresas }) => {
    const grupoNome = porId.get(grupoId);
    return grupoNome ? [{ grupoId, grupoNome, empresas }] : [];
  });
});
