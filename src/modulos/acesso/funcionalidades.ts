import type { PerfilDoCliente } from "@/src/modulos/acesso/perfis";

// Funcionalidades do painel do cliente que o super admin liga ou desliga por perfil (Ponto focal e
// Membro), em Regras do sistema. Regra pura: quem lê o que está gravado é o servidor
// (modulos/regras/servidor.ts). Para separar uma funcionalidade nova por perfil, basta incluí-la aqui
// e conferir `pode` na tela e na rota dela.

export type Funcionalidade = "participantes";

export type DefinicaoDeFuncionalidade = {
  id: Funcionalidade;
  rotulo: string;
  descricao: string;
  // Valor enquanto ninguém altera.
  padrao: Record<PerfilDoCliente, boolean>;
};

export const FUNCIONALIDADES: DefinicaoDeFuncionalidade[] = [
  {
    id: "participantes",
    rotulo: "Participantes",
    descricao: "Aba com os colaboradores convidados para o questionário e quem já respondeu (e-mail, telefone e documento mascarados).",
    padrao: { client_focal_point: true, client_member: false },
  },
];

export type MatrizDeFuncionalidades = Record<Funcionalidade, Record<PerfilDoCliente, boolean>>;

export const MATRIZ_PADRAO = Object.fromEntries(FUNCIONALIDADES.map((item) => [item.id, { ...item.padrao }])) as MatrizDeFuncionalidades;

const PERFIS: PerfilDoCliente[] = ["client_focal_point", "client_member"];

// Cada célula é uma linha da tabela settings: `client_feature:<funcionalidade>:<perfil>` = true/false.
const PREFIXO = "client_feature:";
export const chaveDaFuncionalidade = (id: Funcionalidade, perfil: PerfilDoCliente) => `${PREFIXO}${id}:${perfil}`;

export function lerChaveDaFuncionalidade(chave: string): { id: Funcionalidade; perfil: PerfilDoCliente } | null {
  if (!chave.startsWith(PREFIXO)) return null;
  const [id, perfil] = chave.slice(PREFIXO.length).split(":");
  return validarFuncionalidade(id, perfil, true) ? { id: id as Funcionalidade, perfil: perfil as PerfilDoCliente } : null;
}

// O que pode ser gravado: funcionalidade e perfil conhecidos, valor booleano.
export function validarFuncionalidade(
  id: unknown,
  perfil: unknown,
  ligada: unknown,
): { id: Funcionalidade; perfil: PerfilDoCliente; ligada: boolean } | null {
  const definicao = FUNCIONALIDADES.find((item) => item.id === id);
  const doCliente = PERFIS.find((item) => item === perfil);
  return definicao && doCliente && typeof ligada === "boolean" ? { id: definicao.id, perfil: doCliente, ligada } : null;
}

// Linhas gravadas (chave → valor) por cima do padrão; o resto da tabela settings é ignorado.
export function matrizCom(salvas: Record<string, unknown>): MatrizDeFuncionalidades {
  const matriz = Object.fromEntries(FUNCIONALIDADES.map((item) => [item.id, { ...item.padrao }])) as MatrizDeFuncionalidades;
  for (const [chave, valor] of Object.entries(salvas)) {
    const celula = lerChaveDaFuncionalidade(chave);
    if (celula && typeof valor === "boolean") matriz[celula.id][celula.perfil] = valor;
  }
  return matriz;
}

export function funcionalidadesDoPerfil(matriz: MatrizDeFuncionalidades, perfil: PerfilDoCliente): Funcionalidade[] {
  return FUNCIONALIDADES.filter((item) => matriz[item.id][perfil]).map((item) => item.id);
}
