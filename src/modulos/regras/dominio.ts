// Regras do sistema que o super_admin ajusta na tela. Cada regra tem um valor padrão, usado enquanto
// ninguém a altera, e a validação do que pode ser gravado.

export type Regras = {
  // Quórum atingido há mais tempo que isto não entra no sino.
  janelaDoSinoDias: number;
  // Visita em aberto (no agendamento, sem data) há mais tempo que isto vira pendência na auditoria.
  visitaEmAbertoAlertaDias: number;
  // Snapshot do Pipefy mais velho que isto aparece como atrasado na auditoria.
  snapshotAtrasoAlertaHoras: number;
};

export const REGRAS_PADRAO: Regras = {
  janelaDoSinoDias: 30,
  visitaEmAbertoAlertaDias: 30,
  snapshotAtrasoAlertaHoras: 2,
};

// Chave de cada regra no banco (tabela settings, em inglês); o código usa o nome da propriedade.
export const CHAVE_GRAVADA: Record<keyof Regras, string> = {
  janelaDoSinoDias: "bell_window_days",
  visitaEmAbertoAlertaDias: "open_visit_alert_days",
  snapshotAtrasoAlertaHoras: "snapshot_delay_alert_hours",
};

// Chave gravada → nome da propriedade; chave desconhecida volta como veio (e é ignorada por regrasCom).
export function chaveDoCodigo(gravada: string): string {
  return (Object.keys(CHAVE_GRAVADA) as Array<keyof Regras>).find((chave) => CHAVE_GRAVADA[chave] === gravada) ?? gravada;
}

export type DefinicaoDeRegra = {
  chave: keyof Regras;
  rotulo: string;
  descricao: string;
};

export const DEFINICOES: DefinicaoDeRegra[] = [
  {
    chave: "janelaDoSinoDias",
    rotulo: "Janela do sino (dias)",
    descricao: "Quórum atingido há mais tempo que isto não entra nas notificações.",
  },
  {
    chave: "visitaEmAbertoAlertaDias",
    rotulo: "Visita em aberto: alerta (dias)",
    descricao: "Visita sem data no agendamento há mais tempo que isto vira pendência na auditoria.",
  },
  {
    chave: "snapshotAtrasoAlertaHoras",
    rotulo: "Snapshot atrasado: alerta (horas)",
    descricao: "Snapshot do Pipefy mais velho que isto aparece como atrasado na auditoria.",
  },
];

// Valor válido para a regra (inteiro de 1 a 3650); null quando não serve.
export function validarRegra(chave: string, valor: unknown): { chave: keyof Regras; valor: number } | null {
  const definicao = DEFINICOES.find((item) => item.chave === chave);
  const numero = Number(valor);
  return definicao && Number.isInteger(numero) && numero > 0 && numero <= 3650 ? { chave: definicao.chave, valor: numero } : null;
}

export function regrasCom(salvas: Partial<Record<string, unknown>>): Regras {
  const regras = { ...REGRAS_PADRAO };
  for (const [chave, valor] of Object.entries(salvas)) {
    const valida = validarRegra(chave, valor);
    if (valida) Object.assign(regras, { [valida.chave]: valida.valor });
  }
  return regras;
}
