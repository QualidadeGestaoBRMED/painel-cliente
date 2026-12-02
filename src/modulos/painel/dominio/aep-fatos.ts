import { normalizeText } from "@/src/compartilhado/normalize";
import type { AvaliacaoCopsoq } from "@/src/fontes/copsoq/tipos";
import type { CardDoPipefy } from "@/src/fontes/pipefy/tipos";

// Fatos da jornada de uma AEP, lidos do card filho no Pipefy (fase, campos e anexos) e da avaliação
// na API do COPSOQ. As regras são as combinadas com a operação; cada uma está ao lado do seu fato.
// Se o COPSOQ não lista a avaliação, o questionário não foi disparado ou o card filho tem erro.

export const CAMPO = {
  // "Será realizada visita externa? (NR1)": "Não" tira a visita técnica da jornada.
  visitaExterna: "ser_realizada_visita_externa_nr1",
  dataDaVisita: "informar_data_da_realiza_o_da_visita",
  relatorioDaVisita: "anexar_relat_rio_elaborado",
  documentoSeguranca: "documento_seguran_a_pdf",
  servicoRdt: "servi_o_solicitado_rdt",
  objetivoDaAnalise: "objetivo_da_an_lise",
  // No card pai.
  servicoMapeamento: "servi_o_solicitado_mapeamento_psicossocial_nr1",
  laudo: {
    AEP: "laudo_copsoq_aep",
    AET: "laudo_copsoq_aet",
    "MAPEAMENTO PSIC.": "laudo_copsoq_mapeamento_psicossocial",
  },
} as const;

export type TipoComLaudo = keyof typeof CAMPO.laudo;

const FASE = {
  agendamentoDeVisita: "agendamento de visita externa",
  enviarParaProximaArea: "enviar demandas para a proxima area",
  demandaFinalizadaCliente: "demanda finalizada cliente",
};

export type VisitaFato = {
  // sem_visita: "Será realizada visita externa? (NR1)" = Não (vale sobre a data e a fase), ou campo da
  // data vazio, sem "Sim" e o card fora de "Agendamento de Visita Externa".
  // em_aberto: sem data, e "Sim" ou o card no agendamento.
  // em_aberto: no agendamento, sem data. prevista: data futura. feita: data que já passou.
  estado: "sem_visita" | "em_aberto" | "prevista" | "feita";
  data: string | null;
  // Feita sem a data real: o campo ainda tem a data marcada, no futuro, mas a AEP já foi concluída ou
  // entregue (a elaboração só conclui com o relatório da visita). Mostra a data marcada e a auditoria
  // cobra a data em que a visita aconteceu.
  dataPorConfirmar: boolean;
  // "Não" no campo de visita externa, mas o card tem data da visita ou está no agendamento: a jornada
  // fica sem visita e a auditoria aponta a contradição.
  contradizSemVisita: boolean;
  // Quando a data foi preenchida no Pipefy. O snapshot ainda não guarda isso (lacuna L2).
  escolhidaEm: string | null;
};

export type QuestionarioFato = {
  // nao_disparado: não há pesquisa ligada ao card filho (ainda não foi disparada, ou falta no card).
  // erro: há card de pesquisa no Pipefy, mas o COPSOQ não tem a avaliação.
  // agendado: criada no COPSOQ e ainda não aberta. em_coleta: em_andamento.
  // concluido: coleta encerrada (qualquer status fora de em_andamento, depois de aberta).
  estado: "nao_disparado" | "erro" | "agendado" | "em_coleta" | "concluido";
  enviadoEm: string | null;
  quorumEm: string | null;
  concluidoEm: string | null;
  finalizado: boolean;
};

export type ElaboracaoFato = {
  estado: "aguardando" | "em_andamento" | "concluida";
  inicio: string | null;
  fim: string | null;
  // O que ainda falta para a elaboração contar como feita (anexos e a passagem pela fase).
  pendencias: string[];
};

export type EntregaFato = { entregue: boolean; em: string | null };

export type AepFatos = {
  solicitadaEm: string | null;
  visita: VisitaFato;
  questionario: QuestionarioFato;
  elaboracao: ElaboracaoFato;
  entrega: EntregaFato;
};

const MESES: Record<string, string> = {
  janeiro: "01", fevereiro: "02", marco: "03", abril: "04", maio: "05", junho: "06",
  julho: "07", agosto: "08", setembro: "09", outubro: "10", novembro: "11", dezembro: "12",
};

// Datas do Pipefy chegam como "31 de Julho de 2026, 09:00", no horário de Brasília. ISO passa direto.
export function dataDoPipefy(valor: string | null | undefined): string | null {
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const textual = normalizeText(texto).match(/(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})(?:,\s*(\d{1,2}):(\d{2}))?/);
  if (textual) {
    const [, dia, mes, ano, hora = "00", minuto = "00"] = textual;
    if (!MESES[mes]) return null;
    return new Date(`${ano}-${MESES[mes]}-${dia.padStart(2, "0")}T${hora.padStart(2, "0")}:${minuto}:00-03:00`).toISOString();
  }
  const data = new Date(texto);
  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

const preenchido = (card: CardDoPipefy, campo: string) => Boolean(card.campos[campo]?.valor.trim());

// Entrada na fase. Para finalizações (a passagem que encerra uma etapa), vale a última entrada: se o card
// voltou à fase, conta a vez mais recente. Sem lastTimeIn no snapshot, fica a primeira entrada.
function entradaNaFase(card: CardDoPipefy, fase: string, qual: "primeira" | "ultima"): string | null {
  const entradas = card.fases
    .filter((item) => normalizeText(item.nome).includes(fase))
    .map((item) => (qual === "ultima" ? (item.ultimaEntrada ?? item.entrada) : item.entrada))
    .filter((data): data is string => Boolean(data))
    .sort();
  return (qual === "ultima" ? entradas.at(-1) : entradas[0]) ?? null;
}

const maisRecente = (...datas: Array<string | null>) =>
  datas.filter((data): data is string => Boolean(data)).sort().at(-1) ?? null;

function visitaDoCard(card: CardDoPipefy, agora: number): VisitaFato {
  const campo = card.campos[CAMPO.dataDaVisita];
  const data = dataDoPipefy(campo?.valor);
  const escolhidaEm = data ? (campo?.preenchidoEm ?? null) : null;
  const noAgendamento = normalizeText(card.faseAtual).includes(FASE.agendamentoDeVisita);
  const base = { escolhidaEm: null, dataPorConfirmar: false, contradizSemVisita: false };
  if (normalizeText(card.campos[CAMPO.visitaExterna]?.valor) === "nao") {
    return { ...base, estado: "sem_visita", data: null, contradizSemVisita: Boolean(data) || noAgendamento };
  }
  if (data) return { ...base, estado: new Date(data).getTime() <= agora ? "feita" : "prevista", data, escolhidaEm };
  // "Sim" sem data: vai haver visita, ainda a agendar, em qualquer fase. Sem resposta, decide a fase.
  const vaiTerVisita = normalizeText(card.campos[CAMPO.visitaExterna]?.valor) === "sim";
  return { ...base, estado: noAgendamento || vaiTerVisita ? "em_aberto" : "sem_visita", data: null };
}

// Pesquisa arquivada no COPSOQ só conta se o laudo está anexado no card filho: aí ela foi finalizada,
// com ou sem quórum (há casos que seguem para avaliação sem ele). Sem o laudo, é desconsiderada.
export function pesquisaConta(avaliacao: AvaliacaoCopsoq | null, filho: CardDoPipefy, tipo: TipoComLaudo): boolean {
  if (avaliacao?.status !== "arquivado") return true;
  return preenchido(filho, CAMPO.laudo[tipo]);
}

function questionarioDa(temPesquisa: boolean, avaliacao: AvaliacaoCopsoq | null): QuestionarioFato {
  if (!temPesquisa) return { estado: "nao_disparado", enviadoEm: null, quorumEm: null, concluidoEm: null, finalizado: false };
  if (!avaliacao) return { estado: "erro", enviadoEm: null, quorumEm: null, concluidoEm: null, finalizado: false };
  // Arquivada que chegou até aqui passou por `pesquisaConta`: foi finalizada.
  const finalizado = avaliacao.status === "finalizado" || avaliacao.status === "arquivado";
  const base = { enviadoEm: avaliacao.criadaEm, quorumEm: avaliacao.quorumEm, finalizado };
  if (avaliacao.status === "agendada") return { ...base, estado: "agendado", concluidoEm: null };
  if (avaliacao.status === "em_andamento") return { ...base, estado: "em_coleta", concluidoEm: null };
  return { ...base, estado: "concluido", concluidoEm: avaliacao.quorumEm };
}

export function campoPreenchido(card: CardDoPipefy, campo: string) {
  return preenchido(card, campo);
}

// Elaboração: começa quando o questionário não está mais em coleta e a visita já passou (ou não houve
// visita). Conta como feita com a passagem por "Enviar Demandas para a Próxima Área (Segurança do
// Trabalho)", o laudo do COPSOQ, o Documento Segurança (PDF) e, se houve visita, o relatório dela.
function elaboracaoDa(card: CardDoPipefy, tipo: TipoComLaudo, visita: VisitaFato, questionario: QuestionarioFato): ElaboracaoFato {
  const visitaResolvida = visita.estado === "feita" || visita.estado === "sem_visita";
  const questionarioResolvido = questionario.estado === "concluido";
  const liberada = visitaResolvida && questionarioResolvido;
  // A data marcada de uma visita por confirmar está no futuro: não serve de início.
  const dataDaVisita = visita.estado === "feita" && !visita.dataPorConfirmar ? visita.data : null;
  const inicio = liberada ? maisRecente(dataDaVisita, questionario.concluidoEm) : null;

  const enviadaParaProximaArea = entradaNaFase(card, FASE.enviarParaProximaArea, "ultima");
  const pendencias = [
    ...(enviadaParaProximaArea ? [] : ["passar por Enviar Demandas para a Próxima Área (Segurança do Trabalho)"]),
    ...(preenchido(card, CAMPO.laudo[tipo]) ? [] : [`anexo em ${CAMPO.laudo[tipo]}`]),
    ...(preenchido(card, CAMPO.documentoSeguranca) ? [] : ["anexo em Documento Segurança (PDF)"]),
    ...(visita.data && !preenchido(card, CAMPO.relatorioDaVisita) ? ["anexo em Anexar relatório elaborado"] : []),
  ];
  if (pendencias.length === 0) return { estado: "concluida", inicio, fim: enviadaParaProximaArea, pendencias };
  return { estado: liberada ? "em_andamento" : "aguardando", inicio, fim: null, pendencias };
}

export function fatosDaAep({
  filho,
  tipo,
  solicitadaEm,
  temPesquisa,
  avaliacao,
  agora = Date.now(),
}: {
  filho: CardDoPipefy;
  tipo: TipoComLaudo;
  solicitadaEm: string | null;
  // Há card de pesquisa (neto) ligado ao filho no Pipefy, que conte (ver `pesquisaConta`).
  temPesquisa: boolean;
  // A avaliação dessa pesquisa no COPSOQ; null quando o COPSOQ não a tem.
  avaliacao: AvaliacaoCopsoq | null;
  agora?: number;
}): AepFatos {
  const marcada = visitaDoCard(filho, agora);
  const questionario = questionarioDa(temPesquisa, avaliacao);
  // Entregue: o filho passou por "Demanda Finalizada Cliente" e o COPSOQ está finalizado.
  const finalizadaCliente = entradaNaFase(filho, FASE.demandaFinalizadaCliente, "ultima");
  const entregue = Boolean(finalizadaCliente) && questionario.finalizado;
  // Visita no futuro com a AEP já concluída ou entregue: aconteceu antes do marcado (foi adiantada) e
  // ninguém lançou a data real.
  const adiantada =
    marcada.estado === "prevista" && (entregue || elaboracaoDa(filho, tipo, marcada, questionario).estado === "concluida");
  const visita: VisitaFato = adiantada ? { ...marcada, estado: "feita", dataPorConfirmar: true } : marcada;
  const elaboracao = elaboracaoDa(filho, tipo, visita, questionario);
  return {
    solicitadaEm,
    visita,
    questionario,
    elaboracao,
    entrega: { entregue, em: entregue ? finalizadaCliente : null },
  };
}
