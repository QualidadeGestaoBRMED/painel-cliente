import "server-only";

import { cache } from "react";

import { identidade, pode, type Identidade, type Perfil } from "@/src/modulos/acesso/perfis";
import { acessosDoEmail, listarGrupos, usuarioCadastrado } from "@/src/modulos/acesso/repositorio";

// Super admins: só os de ALLOWED_EMAILS_NR_01 (a mesma lista do painel-copsoq). Não se cadastram pela
// tela, e valem mesmo com o banco vazio, para alguém conseguir entrar e cadastrar os demais.
export function superAdminDoEnv(email: string): boolean {
  return (process.env.ALLOWED_EMAILS_NR_01 ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

// Perfil e escopos do e-mail: super admin (env) > equipe BR MED (banco, com os escopos personalizados) >
// cliente (tem acesso a algum grupo; Ponto focal se for em algum deles). Sem nenhum, null: não entra.
export const identidadeDe = cache(async (email: string | null | undefined): Promise<Identidade | null> => {
  const alvo = String(email ?? "").trim().toLowerCase();
  if (!alvo) return null;
  if (superAdminDoEnv(alvo)) return identidade("super_admin");
  const usuario = await usuarioCadastrado(alvo);
  if (usuario) return identidade(usuario.perfil, usuario.permissoes);
  const acessos = await acessosDoEmail(alvo);
  if (acessos.length === 0) return null;
  return identidade(acessos.some((acesso) => acesso.perfil === "ponto_focal_cliente") ? "ponto_focal_cliente" : "membro_cliente");
});

export const perfilDe = cache(async (email: string | null | undefined): Promise<Perfil | null> => (await identidadeDe(email))?.perfil ?? null);

// Um grupo que o e-mail pode ver. `empresas` (empresa_id do BR NET) vazio: todas as unidades do grupo.
export type Escopo = { grupoId: string; grupoNome: string; empresas: string[] };

// Quem tem o escopo de ver o painel dos clientes vê todos os grupos liberados; o cliente, só os dele.
export const escopoDe = cache(async (email: string): Promise<Escopo[]> => {
  const grupos = await listarGrupos();
  if (pode(await identidadeDe(email), "ver_paineis_dos_clientes")) {
    return grupos.map(({ grupoId, grupoNome }) => ({ grupoId, grupoNome, empresas: [] }));
  }
  const porId = new Map(grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));
  return (await acessosDoEmail(email.toLowerCase())).flatMap(({ grupoId, empresas }) => {
    const grupoNome = porId.get(grupoId);
    return grupoNome ? [{ grupoId, grupoNome, empresas }] : [];
  });
});
