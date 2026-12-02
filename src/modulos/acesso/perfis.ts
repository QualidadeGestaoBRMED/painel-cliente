// Perfis do painel e o que cada um pode fazer. Regra pura: quem decide o perfil é o servidor
// (modulos/acesso/servidor.ts); aqui só se diz o que ele libera.
//   super_admin  define as regras do sistema e quem é customer; faz tudo o que o customer faz;
//   customer     equipe da BR MED: cadastra grupos e acessos de clientes e vê a auditoria dos dados;
//   client       cliente: vê só o painel dos grupos e unidades em que foi cadastrado.

export type Perfil = "super_admin" | "customer" | "client";

export type Permissao =
  | "ver_todos_os_grupos"
  | "gerir_grupos_e_acessos"
  | "ver_auditoria"
  | "gerir_usuarios"
  | "gerir_regras";

const PERMISSOES: Record<Perfil, Permissao[]> = {
  super_admin: ["ver_todos_os_grupos", "gerir_grupos_e_acessos", "ver_auditoria", "gerir_usuarios", "gerir_regras"],
  customer: ["ver_todos_os_grupos", "gerir_grupos_e_acessos", "ver_auditoria"],
  client: [],
};

export function pode(perfil: Perfil | null, permissao: Permissao): boolean {
  return perfil ? PERMISSOES[perfil].includes(permissao) : false;
}

export function perfilInterno(perfil: Perfil | null): boolean {
  return perfil === "super_admin" || perfil === "customer";
}

export const ROTULO_DO_PERFIL: Record<Perfil, string> = {
  super_admin: "Super admin",
  customer: "Customer",
  client: "Cliente",
};
