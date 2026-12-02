// Regras do sistema que o super_admin ajusta na tela. Cada regra tem um valor padrão, usado enquanto
// ninguém a altera, e a validação do que pode ser gravado.

export type Regras = {
  // Quórum atingido há mais tempo que isto não entra no sino.
  janelaDoSinoDias: number;
  // Solicitantes de teste: unidades cujo card pai foi aberto por eles não aparecem no painel e
  // ficam listadas na auditoria.
  emailsDeTeste: string[];
  // Visita em aberto (no agendamento, sem data) há mais tempo que isto vira pendência na auditoria.
  visitaEmAbertoAlertaDias: number;
  // Snapshot do Pipefy mais velho que isto aparece como atrasado na auditoria.
  snapshotAtrasoAlertaHoras: number;
};

export const REGRAS_PADRAO: Regras = {
  janelaDoSinoDias: 30,
  emailsDeTeste: [
    "leonardo.lopes@grupobrmed.com.br",
    "thiago.simoes@grupobrmed.com.br",
    "breno.rios@grupobrmed.com.br",
    "gabriel.rodrigues@grupobrmed.com.br",
  ],
  visitaEmAbertoAlertaDias: 30,
  snapshotAtrasoAlertaHoras: 2,
};

export type DefinicaoDeRegra = {
  chave: keyof Regras;
  rotulo: string;
  descricao: string;
  tipo: "numero" | "lista_de_emails";
};

export const DEFINICOES: DefinicaoDeRegra[] = [
  {
    chave: "emailsDeTeste",
    rotulo: "Solicitantes de teste",
    descricao: "Unidades cujo card pai foi aberto por estes e-mails não aparecem no painel e ficam listadas na auditoria.",
    tipo: "lista_de_emails",
  },
  {
    chave: "janelaDoSinoDias",
    rotulo: "Janela do sino (dias)",
    descricao: "Quórum atingido há mais tempo que isto não entra nas notificações.",
    tipo: "numero",
  },
  {
    chave: "visitaEmAbertoAlertaDias",
    rotulo: "Visita em aberto: alerta (dias)",
    descricao: "Visita sem data no agendamento há mais tempo que isto vira pendência na auditoria.",
    tipo: "numero",
  },
  {
    chave: "snapshotAtrasoAlertaHoras",
    rotulo: "Snapshot atrasado: alerta (horas)",
    descricao: "Snapshot do Pipefy mais velho que isto aparece como atrasado na auditoria.",
    tipo: "numero",
  },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Valor válido para a regra, já normalizado; null quando não serve.
export function validarRegra(chave: string, valor: unknown): { chave: keyof Regras; valor: number | string[] } | null {
  const definicao = DEFINICOES.find((item) => item.chave === chave);
  if (!definicao) return null;
  if (definicao.tipo === "numero") {
    const numero = Number(valor);
    return Number.isInteger(numero) && numero > 0 && numero <= 3650 ? { chave: definicao.chave, valor: numero } : null;
  }
  if (!Array.isArray(valor)) return null;
  const emails = [...new Set(valor.map((item) => String(item).trim().toLowerCase()).filter(Boolean))];
  return emails.every((email) => EMAIL.test(email)) ? { chave: definicao.chave, valor: emails } : null;
}

export function regrasCom(salvas: Partial<Record<string, unknown>>): Regras {
  const regras = { ...REGRAS_PADRAO };
  for (const [chave, valor] of Object.entries(salvas)) {
    const valida = validarRegra(chave, valor);
    if (valida) Object.assign(regras, { [valida.chave]: valida.valor });
  }
  return regras;
}
