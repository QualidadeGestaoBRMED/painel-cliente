// Perfis do painel e o que cada um pode fazer. Regra pura: quem decide o perfil é o servidor
// (modulos/acesso/servidor.ts); aqui só se diz o que ele libera.
//   super_admin  só os e-mails de ALLOWED_EMAILS_NR_01: define as regras do sistema e faz tudo o que o member faz;
//   member       equipe da BR MED: faz tudo o que o customer faz e cadastra members e customers;
//   customer     equipe da BR MED: cadastra grupos e acessos de clientes e vê a auditoria dos dados;
//   client       cliente: vê só o painel dos grupos e unidades em que foi cadastrado.

export type Perfil = "super_admin" | "member" | "customer" | "client";

export type Permissao =
  | "ver_todos_os_grupos"
  | "gerir_grupos_e_acessos"
  | "ver_auditoria"
  | "gerir_usuarios"
  | "gerir_regras";

const PERMISSOES: Record<Perfil, Permissao[]> = {
  super_admin: ["ver_todos_os_grupos", "gerir_grupos_e_acessos", "ver_auditoria", "gerir_usuarios", "gerir_regras"],
  member: ["ver_todos_os_grupos", "gerir_grupos_e_acessos", "ver_auditoria", "gerir_usuarios"],
  customer: ["ver_todos_os_grupos", "gerir_grupos_e_acessos", "ver_auditoria"],
  client: [],
};

export function pode(perfil: Perfil | null, permissao: Permissao): boolean {
  return perfil ? PERMISSOES[perfil].includes(permissao) : false;
}

export function perfilInterno(perfil: Perfil | null): boolean {
  return perfil !== null && perfil !== "client";
}

export const ROTULO_DO_PERFIL: Record<Perfil, string> = {
  super_admin: "Super admin",
  member: "Member",
  customer: "Customer",
  client: "Cliente",
};
