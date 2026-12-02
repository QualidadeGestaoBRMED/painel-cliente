// Perfis do painel e os escopos (permissões) que cada um tem. Regra pura: quem decide o perfil de um
// e-mail é o servidor (modulos/acesso/servidor.ts); aqui só se diz o que ele libera.
//
// BR MED
//   super_admin            só os e-mails de ALLOWED_EMAILS_NR_01; todos os escopos, inclusive as regras
//                          do sistema, e é o único que personaliza os escopos de cada pessoa;
//   account_coordinator  cadastra Membros BR MED e clientes, libera e exclui grupos;
//   brmed_member           audita, vê o painel dos clientes e adiciona clientes (não remove).
// Cliente (perfil gravado em cada acesso a um grupo)
//   client_focal_point    contato principal; hoje vê o mesmo que o membro, e é quem vai receber os
//                          recursos exclusivos do cliente;
//   client_member         só vê o painel das unidades em que foi cadastrado.

export type Perfil = "super_admin" | "account_coordinator" | "brmed_member" | "client_focal_point" | "client_member";
// Perfis da BR MED que se cadastram na tela de usuários (o super admin vem do env).
export type PerfilDaEquipe = "account_coordinator" | "brmed_member";
export type PerfilDoCliente = "client_focal_point" | "client_member";

export const PERFIS_DA_EQUIPE: PerfilDaEquipe[] = ["account_coordinator", "brmed_member"];
export const PERFIS_DO_CLIENTE: PerfilDoCliente[] = ["client_focal_point", "client_member"];

export type Permissao =
  | "view_client_panels"
  | "view_audit"
  | "add_clients"
  | "remove_clients"
  | "release_groups"
  | "delete_groups"
  | "manage_brmed_members"
  | "manage_account_coordinators"
  | "manage_settings";

export type Escopo = {
  id: Permissao;
  area: "Painel" | "Clientes" | "Grupos" | "Equipe BR MED" | "Sistema";
  rotulo: string;
  descricao: string;
  // false: só o super admin do env tem, e não se concede a ninguém.
  concedivel: boolean;
};

// Todos os escopos, na ordem em que aparecem na tela.
export const ESCOPOS: Escopo[] = [
  { id: "view_client_panels", area: "Painel", rotulo: "Ver o painel dos clientes", descricao: "Abre o painel de qualquer grupo liberado, como o cliente vê.", concedivel: true },
  { id: "view_audit", area: "Painel", rotulo: "Ver a auditoria", descricao: "Erros e pendências de dados de todos os grupos, com o card onde corrigir.", concedivel: true },
  { id: "add_clients", area: "Clientes", rotulo: "Adicionar e alterar clientes", descricao: "Dá a um e-mail de cliente acesso a um grupo e escolhe as unidades que ele vê.", concedivel: true },
  { id: "remove_clients", area: "Clientes", rotulo: "Remover clientes", descricao: "Tira o acesso de um e-mail de cliente a um grupo.", concedivel: true },
  { id: "release_groups", area: "Grupos", rotulo: "Liberar grupos", descricao: "Coloca um grupo do BR NET no painel, depois da lista de verificação.", concedivel: true },
  { id: "delete_groups", area: "Grupos", rotulo: "Excluir grupos", descricao: "Tira um grupo do painel e apaga os acessos dos clientes dele.", concedivel: true },
  { id: "manage_brmed_members", area: "Equipe BR MED", rotulo: "Cadastrar e remover Membros BR MED", descricao: "Gerencia quem tem o perfil Membro BR MED.", concedivel: true },
  { id: "manage_account_coordinators", area: "Equipe BR MED", rotulo: "Cadastrar e remover Coordenadores de Contas", descricao: "Gerencia quem tem o perfil Coordenador de Contas.", concedivel: true },
  { id: "manage_settings", area: "Sistema", rotulo: "Alterar as regras do sistema", descricao: "Janela do sino e alertas da auditoria. Só super admin.", concedivel: false },
];

const TODAS = ESCOPOS.map((escopo) => escopo.id);
const CONCEDIVEIS = new Set(ESCOPOS.filter((escopo) => escopo.concedivel).map((escopo) => escopo.id));

export const ESCOPOS_DO_PERFIL: Record<Perfil, Permissao[]> = {
  super_admin: TODAS,
  account_coordinator: [
    "view_client_panels",
    "view_audit",
    "add_clients",
    "remove_clients",
    "release_groups",
    "delete_groups",
    "manage_brmed_members",
  ],
  brmed_member: ["view_client_panels", "view_audit", "add_clients"],
  client_focal_point: [],
  client_member: [],
};

// Quem está usando o painel: o perfil e os escopos que valem para ele.
export type Identidade = { perfil: Perfil; permissoes: readonly Permissao[] };

// Escopos personalizados (só para a equipe) trocam os do perfil; o que não se concede é descartado.
export function identidade(perfil: Perfil, personalizadas: readonly string[] | null = null): Identidade {
  if (perfil === "super_admin" || !personalizadas || !PERFIS_DA_EQUIPE.includes(perfil as PerfilDaEquipe)) {
    return { perfil, permissoes: ESCOPOS_DO_PERFIL[perfil] };
  }
  return { perfil, permissoes: TODAS.filter((id) => CONCEDIVEIS.has(id) && personalizadas.includes(id)) };
}

// Normaliza os escopos pedidos para gravar; null quando são exatamente os do perfil.
export function escoposParaGravar(perfil: PerfilDaEquipe, pedidas: readonly string[]): Permissao[] | null {
  const validas = TODAS.filter((id) => CONCEDIVEIS.has(id) && pedidas.includes(id));
  const padrao = ESCOPOS_DO_PERFIL[perfil];
  return validas.length === padrao.length && validas.every((id) => padrao.includes(id)) ? null : validas;
}

export function pode(quem: Identidade | null, ...permissoes: Permissao[]): boolean {
  return Boolean(quem && permissoes.some((permissao) => quem.permissoes.includes(permissao)));
}

// Quem pode cadastrar (ou remover) alguém com este perfil da equipe.
export function podeGerirPerfil(quem: Identidade | null, alvo: PerfilDaEquipe): boolean {
  return pode(quem, alvo === "account_coordinator" ? "manage_account_coordinators" : "manage_brmed_members");
}

// Personalizar os escopos de uma pessoa é só do super admin.
export function podePersonalizarEscopos(quem: Identidade | null): boolean {
  return quem?.perfil === "super_admin";
}

export function perfilInterno(perfil: Perfil | null): boolean {
  return perfil === "super_admin" || perfil === "account_coordinator" || perfil === "brmed_member";
}

export const ROTULO_DO_PERFIL: Record<Perfil, string> = {
  super_admin: "Super admin",
  account_coordinator: "Coordenador de Contas",
  brmed_member: "Membro BR MED",
  client_focal_point: "Ponto focal Cliente",
  client_member: "Membro Cliente",
};

// Páginas da área administrativa e o escopo que abre cada uma (basta um).
export const PAGINAS_DO_ADMIN = {
  auditoria: ["view_audit"],
  grupos: ["add_clients", "remove_clients", "release_groups", "delete_groups"],
  usuarios: ["manage_brmed_members", "manage_account_coordinators"],
  regras: ["manage_settings"],
} satisfies Record<string, Permissao[]>;
