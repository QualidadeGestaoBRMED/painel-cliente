import "server-only";

import { cache } from "react";

import { identidade, pode, type Identidade, type Perfil, type PerfilDoCliente } from "@/src/modulos/acesso/perfis";
import { acessosDoEmail, listarGrupos, usuarioCadastrado } from "@/src/modulos/acesso/repositorio";
import { env } from "@/src/config";

// Super admins: só os de ALLOWED_EMAILS_NR_01 (a mesma lista do painel-copsoq). Não se cadastram pela
// tela, e valem mesmo com o banco vazio, para alguém conseguir entrar e cadastrar os demais.
export function superAdminDoEnv(email: string): boolean {
  return env.superAdmins().includes(email.toLowerCase());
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
  return identidade(acessos.some((acesso) => acesso.perfil === "client_focal_point") ? "client_focal_point" : "client_member");
});

export const perfilDe = cache(async (email: string | null | undefined): Promise<Perfil | null> => (await identidadeDe(email))?.perfil ?? null);

// Um grupo que o e-mail pode ver. `empresas` (empresa_id do BR NET) vazio: todas as unidades do grupo.
// `perfil`: o do acesso àquele grupo (a mesma pessoa pode ser Ponto focal num e Membro em outro); a
// equipe BR MED vê sempre como Ponto focal.
export type Escopo = { grupoId: string; grupoNome: string; empresas: string[]; perfil: PerfilDoCliente };

// Quem tem o escopo de ver o painel dos clientes vê todos os grupos liberados; o cliente, só os dele.
export const escopoDe = cache(async (email: string): Promise<Escopo[]> => {
  const grupos = await listarGrupos();
  if (pode(await identidadeDe(email), "view_client_panels")) {
    return grupos.map(({ grupoId, grupoNome }) => ({ grupoId, grupoNome, empresas: [], perfil: "client_focal_point" as const }));
  }
  const porId = new Map(grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));
  return (await acessosDoEmail(email.toLowerCase())).flatMap(({ grupoId, empresas, perfil }) => {
    const grupoNome = porId.get(grupoId);
    return grupoNome ? [{ grupoId, grupoNome, empresas, perfil }] : [];
  });
});
