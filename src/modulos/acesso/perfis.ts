// Perfis do painel e os escopos (permissões) que cada um tem. Regra pura: quem decide o perfil de um
// e-mail é o servidor (modulos/acesso/servidor.ts); aqui só se diz o que ele libera.
//
// BR MED
//   super_admin            só os e-mails de ALLOWED_EMAILS_NR_01; todos os escopos, inclusive as regras
//                          do sistema, e é o único que personaliza os escopos de cada pessoa;
//   coordenador_de_contas  cadastra Membros BR MED e clientes, libera e exclui grupos;
//   membro_brmed           audita, vê o painel dos clientes e adiciona clientes (não remove).
// Cliente (perfil gravado em cada acesso a um grupo)
//   ponto_focal_cliente    contato principal; hoje vê o mesmo que o membro, e é quem vai receber os
//                          recursos exclusivos do cliente;
//   membro_cliente         só vê o painel das unidades em que foi cadastrado.

export type Perfil = "super_admin" | "coordenador_de_contas" | "membro_brmed" | "ponto_focal_cliente" | "membro_cliente";
// Perfis da BR MED que se cadastram na tela de usuários (o super admin vem do env).
export type PerfilDaEquipe = "coordenador_de_contas" | "membro_brmed";
export type PerfilDoCliente = "ponto_focal_cliente" | "membro_cliente";

export const PERFIS_DA_EQUIPE: PerfilDaEquipe[] = ["coordenador_de_contas", "membro_brmed"];
export const PERFIS_DO_CLIENTE: PerfilDoCliente[] = ["ponto_focal_cliente", "membro_cliente"];

export type Permissao =
  | "ver_paineis_dos_clientes"
  | "ver_auditoria"
  | "adicionar_clientes"
  | "remover_clientes"
  | "liberar_grupos"
  | "excluir_grupos"
  | "gerir_membros_brmed"
  | "gerir_coordenadores"
  | "gerir_regras";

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
  { id: "ver_paineis_dos_clientes", area: "Painel", rotulo: "Ver o painel dos clientes", descricao: "Abre o painel de qualquer grupo liberado, como o cliente vê.", concedivel: true },
  { id: "ver_auditoria", area: "Painel", rotulo: "Ver a auditoria", descricao: "Erros e pendências de dados de todos os grupos, com o card onde corrigir.", concedivel: true },
  { id: "adicionar_clientes", area: "Clientes", rotulo: "Adicionar e alterar clientes", descricao: "Dá a um e-mail de cliente acesso a um grupo e escolhe as unidades que ele vê.", concedivel: true },
  { id: "remover_clientes", area: "Clientes", rotulo: "Remover clientes", descricao: "Tira o acesso de um e-mail de cliente a um grupo.", concedivel: true },
  { id: "liberar_grupos", area: "Grupos", rotulo: "Liberar grupos", descricao: "Coloca um grupo do BR NET no painel, depois da lista de verificação.", concedivel: true },
  { id: "excluir_grupos", area: "Grupos", rotulo: "Excluir grupos", descricao: "Tira um grupo do painel e apaga os acessos dos clientes dele.", concedivel: true },
  { id: "gerir_membros_brmed", area: "Equipe BR MED", rotulo: "Cadastrar e remover Membros BR MED", descricao: "Gerencia quem tem o perfil Membro BR MED.", concedivel: true },
  { id: "gerir_coordenadores", area: "Equipe BR MED", rotulo: "Cadastrar e remover Coordenadores de Contas", descricao: "Gerencia quem tem o perfil Coordenador de Contas.", concedivel: true },
  { id: "gerir_regras", area: "Sistema", rotulo: "Alterar as regras do sistema", descricao: "Janela do sino e alertas da auditoria. Só super admin.", concedivel: false },
];

const TODAS = ESCOPOS.map((escopo) => escopo.id);
const CONCEDIVEIS = new Set(ESCOPOS.filter((escopo) => escopo.concedivel).map((escopo) => escopo.id));

export const ESCOPOS_DO_PERFIL: Record<Perfil, Permissao[]> = {
  super_admin: TODAS,
  coordenador_de_contas: [
    "ver_paineis_dos_clientes",
    "ver_auditoria",
    "adicionar_clientes",
    "remover_clientes",
    "liberar_grupos",
    "excluir_grupos",
    "gerir_membros_brmed",
  ],
  membro_brmed: ["ver_paineis_dos_clientes", "ver_auditoria", "adicionar_clientes"],
  ponto_focal_cliente: [],
  membro_cliente: [],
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
  return pode(quem, alvo === "coordenador_de_contas" ? "gerir_coordenadores" : "gerir_membros_brmed");
}

// Personalizar os escopos de uma pessoa é só do super admin.
export function podePersonalizarEscopos(quem: Identidade | null): boolean {
  return quem?.perfil === "super_admin";
}

export function perfilInterno(perfil: Perfil | null): boolean {
  return perfil === "super_admin" || perfil === "coordenador_de_contas" || perfil === "membro_brmed";
}

export const ROTULO_DO_PERFIL: Record<Perfil, string> = {
  super_admin: "Super admin",
  coordenador_de_contas: "Coordenador de Contas",
  membro_brmed: "Membro BR MED",
  ponto_focal_cliente: "Ponto focal Cliente",
  membro_cliente: "Membro Cliente",
};

// Páginas da área administrativa e o escopo que abre cada uma (basta um).
export const PAGINAS_DO_ADMIN = {
  auditoria: ["ver_auditoria"],
  grupos: ["adicionar_clientes", "remover_clientes", "liberar_grupos", "excluir_grupos"],
  usuarios: ["gerir_membros_brmed", "gerir_coordenadores"],
  regras: ["gerir_regras"],
} satisfies Record<string, Permissao[]>;
