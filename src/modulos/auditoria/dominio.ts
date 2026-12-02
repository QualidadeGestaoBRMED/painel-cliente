import { normalizeText } from "@/src/compartilhado/normalize";
import type { AnaliseDoGrupo, ServicoAnalisado, UnidadeAnalisada } from "@/src/modulos/painel/dominio/montagem";
import type { Regras } from "@/src/modulos/regras/dominio";

// Auditoria dos dados: o que está errado ou faltando, unidade por unidade, com o card onde
// corrigir. Lê a mesma análise que monta o painel, então aponta exatamente o que o cliente vê de errado.

export type Gravidade = "erro" | "pendencia";

export type Achado = {
  // Estável entre leituras: código + card.
  id: string;
  gravidade: Gravidade;
  codigo: string;
  titulo: string;
  detalhe: string;
  grupo: string;
  unidade: string;
  // Card onde está o problema (pai, filho ou pesquisa) e o campo ou a fase.
  card: string | null;
  onde: string;
};

export const LINK_DO_CARD = (card: string) => `https://app.pipefy.com/open-cards/${card}`;

const DIA = 86_400_000;
const diaMes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });
const data = (iso: string | null | undefined) => (iso ? diaMes.format(new Date(iso)) : "—");

function nomeDa(unidade: UnidadeAnalisada) {
  return unidade.unidade?.nome ?? unidade.filhos[0]?.empresa ?? unidade.pai;
}

function passouPelaFase(servico: ServicoAnalisado, fase: string) {
  return servico.card.fases.some((item) => normalizeText(item.nome).includes(fase) && item.entrada);
}

function achadosDoServico(servico: ServicoAnalisado, unidade: UnidadeAnalisada, regras: Regras, agora: number) {
  const { fatos, filho, card } = servico;
  const achados: Array<Omit<Achado, "id" | "grupo" | "unidade">> = [];
  const sigla = servico.servico.sigla;

  // Arquivado sem entrega: fica fora do painel; o resto do serviço não interessa.
  if (servico.arquivado === "sem_inicio") {
    achados.push({
      gravidade: "erro",
      codigo: "arquivado_sem_inicio",
      titulo: `Serviço ${sigla} arquivado sem ter começado`,
      detalhe: "O card filho está no arquivo, mas a jornada nem começou (sem visita, questionário ou elaboração). A unidade não mostra esse serviço ao cliente.",
      card: filho.id,
      onde: "Fase atual do card filho",
    });
    return achados;
  }
  if (servico.arquivado === "sem_entrega") {
    achados.push({
      gravidade: "pendencia",
      codigo: "arquivado_sem_entrega",
      titulo: `Serviço ${sigla} arquivado no meio do processo`,
      detalhe: "O card filho está no arquivo depois de começar, sem a AEP ter sido entregue. A unidade não mostra esse serviço ao cliente.",
      card: filho.id,
      onde: "Fase atual do card filho",
    });
    return achados;
  }

  if (!servico.cardNoSnapshot) {
    achados.push({
      gravidade: "erro",
      codigo: "filho_fora_do_snapshot",
      titulo: `Card do serviço ${sigla} sem dados no snapshot`,
      detalhe: "As regras rodaram só com a linha: sem campos nem anexos, visita e elaboração podem estar erradas.",
      card: filho.id,
      onde: "dashboard_pipefy_cards",
    });
  }

  const paiCriadoEm = unidade.cardPai?.criadoEm;
  if (paiCriadoEm && card.criadoEm && card.criadoEm < paiCriadoEm) {
    achados.push({
      gravidade: "erro",
      codigo: "filho_antes_do_pai",
      titulo: "Card filho criado antes do card pai",
      detalhe: `Filho criado em ${data(card.criadoEm)}, pai em ${data(paiCriadoEm)}. A relação pai e filho provavelmente está errada.`,
      card: filho.id,
      onde: "Conexão com o card pai",
    });
  }

  for (const item of servico.ligadas) {
    if (servico.avaliacao && item.id === servico.pesquisa?.id) continue;
    if (servico.descartadas.includes(item)) {
      achados.push({
        gravidade: "pendencia",
        codigo: "pesquisa_desconsiderada",
        titulo: "Pesquisa arquivada sem laudo, desconsiderada",
        detalhe: `A pesquisa ${item.id} está arquivada no COPSOQ e o card filho não tem o laudo anexado.`,
        card: item.id,
        onde: "Pipe COPSOQ",
      });
    } else if (item.id === servico.pesquisa?.id) {
      achados.push({
        gravidade: "erro",
        codigo: "pesquisa_sem_avaliacao",
        titulo: "Card de pesquisa sem avaliação no COPSOQ",
        detalhe: `A pesquisa ${item.id} está ligada ao card filho, mas o COPSOQ não tem a avaliação para este grupo. O cliente vê o questionário como não enviado.`,
        card: item.id,
        onde: "API do COPSOQ (avaliacao_cliente)",
      });
    }
  }

  const tipoDaLinha = filho.tipoDemanda === "OUTROS" ? null : filho.tipoDemanda;
  if (tipoDaLinha && tipoDaLinha !== servico.tipo) {
    achados.push({
      gravidade: "pendencia",
      codigo: "tipo_divergente",
      titulo: "Tipo do serviço diverge do sync",
      detalhe: `Os campos do card dizem ${servico.tipo}; o sync do painel-copsoq deduziu ${tipoDaLinha}. O painel usa os campos.`,
      card: filho.id,
      onde: "Serviço Solicitado / Objetivo da análise",
    });
  }

  if (fatos.questionario.estado === "nao_disparado" && fatos.visita.estado !== "sem_visita") {
    achados.push({
      gravidade: "pendencia",
      codigo: "questionario_nao_disparado",
      titulo: "Questionário não disparado",
      detalhe: "A avaliação já começou (há visita), mas não há card de pesquisa ligado ao card filho.",
      card: filho.id,
      onde: "Conexão com o pipe COPSOQ",
    });
  }

  const desdeDaVisita = servico.jornada.atividades.find((item) => item.tipo === "visita")?.desde ?? null;
  if (fatos.visita.estado === "em_aberto" && desdeDaVisita && agora - new Date(desdeDaVisita).getTime() > regras.visitaEmAbertoAlertaDias * DIA) {
    achados.push({
      gravidade: "pendencia",
      codigo: "visita_em_aberto",
      titulo: "Visita sem data há muito tempo",
      detalhe: `Em "Agendamento de Visita Externa" desde ${data(desdeDaVisita)}, sem data da visita.`,
      card: filho.id,
      onde: "Informar data inicial da realização da visita",
    });
  }

  if (fatos.visita.contradizSemVisita) {
    achados.push({
      gravidade: "pendencia",
      codigo: "visita_contradiz_campo",
      titulo: "Sem visita externa, mas com visita no card",
      detalhe: '"Será realizada visita externa? (NR1)" está como Não, mas o card tem data da visita ou está em "Agendamento de Visita Externa". O cliente vê a unidade sem visita técnica.',
      card: filho.id,
      onde: "Será realizada visita externa? (NR1)",
    });
  }

  if (fatos.visita.dataPorConfirmar) {
    achados.push({
      gravidade: "pendencia",
      codigo: "visita_sem_data_real",
      titulo: "Visita com data no futuro e AEP já concluída",
      detalhe: `A visita está marcada para ${data(fatos.visita.data)}, mas a AEP já foi ${fatos.entrega.entregue ? "entregue" : "concluída"}. O cliente vê a visita como feita nessa data; lance a data em que ela aconteceu de fato.`,
      card: filho.id,
      onde: "Informar data inicial da realização da visita",
    });
  }

  const pendenciasDeAnexo = fatos.elaboracao.pendencias.filter((item) => item.startsWith("anexo"));
  if (passouPelaFase(servico, "enviar demandas para a proxima area") && pendenciasDeAnexo.length > 0) {
    achados.push({
      gravidade: "erro",
      codigo: "elaboracao_sem_anexos",
      titulo: "Elaboração enviada sem os anexos",
      detalhe: `Passou por "Enviar Demandas para a Próxima Área", mas falta: ${pendenciasDeAnexo.join("; ")}.`,
      card: filho.id,
      onde: "Anexos do card filho",
    });
  }

  if (passouPelaFase(servico, "demanda finalizada cliente") && !fatos.questionario.finalizado) {
    achados.push({
      gravidade: "erro",
      codigo: "finalizada_sem_copsoq",
      titulo: "Demanda finalizada com o COPSOQ em aberto",
      detalhe: `O card passou por "Demanda Finalizada Cliente", mas a pesquisa não está finalizada no COPSOQ. O cliente não vê a AEP como entregue.`,
      card: servico.pesquisa?.id ?? filho.id,
      onde: servico.pesquisa ? "Status da avaliação no COPSOQ" : "Conexão com o pipe COPSOQ",
    });
  }

  if (fatos.questionario.estado === "concluido" && !fatos.questionario.quorumEm) {
    achados.push({
      gravidade: "pendencia",
      codigo: "coleta_sem_data_de_fim",
      titulo: "Coleta encerrada sem data de quórum",
      detalhe: "O questionário saiu de em_andamento sem quorum_reached_at: a coleta e o início da elaboração ficam sem data.",
      card: servico.pesquisa?.id ?? filho.id,
      onde: "quorum_reached_at no COPSOQ",
    });
  }

  return achados;
}

export function auditarGrupo(analise: AnaliseDoGrupo, regras: Regras, agora = Date.now()): Achado[] {
  const achados: Achado[] = [];
  for (const unidade of analise.unidades) {
    const base = { grupo: analise.grupo, unidade: nomeDa(unidade) };
    const incluir = (achado: Omit<Achado, "id" | "grupo" | "unidade">) =>
      achados.push({ ...achado, ...base, id: `${achado.codigo}:${achado.card ?? unidade.pai}` });

    if (unidade.semFilho) {
      incluir({
        gravidade: "pendencia",
        codigo: "demanda_sem_filho",
        titulo: "Demanda sem card filho",
        detalhe: "O card pai ainda não tem card filho (serviço). O cliente vê a unidade como não iniciada.",
        card: unidade.pai,
        onde: "Card pai",
      });
    }
    if (!unidade.cardPai) {
      incluir({
        gravidade: "erro",
        codigo: "pai_fora_do_snapshot",
        titulo: "Card pai sem dados no snapshot",
        detalhe: "A solicitação fica sem data.",
        card: unidade.pai,
        onde: "dashboard_pipefy_cards",
      });
    }
    for (const servico of unidade.servicos) achadosDoServico(servico, unidade, regras, agora).forEach(incluir);
  }
  return achados;
}

// Liberar um grupo no painel exige que quem libera tenha verificado cada pendência atual do grupo
// (lista de verificação): o que sobra aqui impede a liberação. Depois de liberado, não se confere mais.
export function pendenciasNaoVerificadas(achados: Achado[], verificados: readonly string[]): Achado[] {
  const feitos = new Set(verificados);
  return achados.filter((achado) => !feitos.has(achado.id));
}

// Demandas NR-01 cujo card pai não tem empresa do BR NET (campo vazio, ou registro sem group_id): não
// caem em grupo nenhum, então não aparecem no painel de ninguém.
export function demandasSemGrupo(pais: Array<{ pai: string; temEmpresa: boolean }>): Achado[] {
  return pais.map(({ pai, temEmpresa }) => {
    return {
      grupo: "Sem grupo",
      unidade: "—",
      card: pai,
      id: `pai_sem_grupo:${pai}`,
      gravidade: "erro" as const,
      codigo: "pai_sem_grupo",
      titulo: "Demanda NR-01 sem grupo do BR NET",
      detalhe: temEmpresa
        ? 'O registro da empresa na tabela "DB - BR NET" não tem group_id. A demanda não aparece no painel de nenhum cliente.'
        : 'O card pai não tem o campo "[New] Informar a empresa (BR NET)" preenchido. A demanda não aparece no painel de nenhum cliente.',
      onde: "[New] Informar a empresa (BR NET) (card pai)",
    };
  });
}

// Saúde da fonte, que vale para todos os grupos: snapshot atrasado e dados que ele não traz.
export function saudeDosDados(
  { atualizadoEm, analises }: { atualizadoEm: string | null; analises: AnaliseDoGrupo[] },
  regras: Regras,
  agora = Date.now(),
): Achado[] {
  const achados: Achado[] = [];
  const geral = (achado: Omit<Achado, "id" | "grupo" | "unidade" | "card">) =>
    achados.push({ ...achado, id: achado.codigo, grupo: "Todos", unidade: "—", card: null });

  if (!atualizadoEm || agora - new Date(atualizadoEm).getTime() > regras.snapshotAtrasoAlertaHoras * 3_600_000) {
    geral({
      gravidade: "erro",
      codigo: "snapshot_atrasado",
      titulo: "Snapshot do Pipefy atrasado",
      detalhe: atualizadoEm
        ? `Última gravação em ${new Date(atualizadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. O sync do painel-copsoq deveria rodar a cada 30 minutos.`
        : "O snapshot não tem data de gravação.",
      onde: "Workflow sync-dashboard.yml do painel-copsoq",
    });
  }
  const cards = analises.flatMap((analise) => analise.unidades.flatMap((unidade) => unidade.servicos.map((servico) => servico.card)));
  if (cards.length > 0 && !cards.some((card) => card.fases.some((fase) => fase.ultimaEntrada))) {
    geral({
      gravidade: "pendencia",
      codigo: "sem_last_time_in",
      titulo: "Snapshot sem a última entrada nas fases",
      detalhe: "As finalizações usam a primeira entrada na fase. Falta o sync pedir lastTimeIn ao Pipefy.",
      onde: "phases_history no sync do painel-copsoq",
    });
  }
  if (cards.length > 0 && !cards.some((card) => Object.values(card.campos).some((campo) => campo.preenchidoEm))) {
    geral({
      gravidade: "pendencia",
      codigo: "sem_filled_at",
      titulo: "Snapshot sem a data de preenchimento dos campos",
      detalhe: "\"Você escolheu a data da visita\" fica sem data. Falta o sync pedir filled_at ao Pipefy.",
      onde: "fields no sync do painel-copsoq",
    });
  }
  return achados;
}
