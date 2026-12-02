import {
  CAMPO,
  campoPreenchido,
  dataDoPipefy,
  fatosDaAep,
  pesquisaConta,
  type AepFatos,
  type AvaliacaoCopsoq,
  type CardDoPipefy,
  type TipoComLaudo,
} from "@/src/core/services/aep-fatos.service";
import { jornadaDaUnidade } from "@/src/core/services/cliente-jornada.service";
import { quorumDoCopsoq } from "@/src/core/services/cliente-quorum.service";
import { isNr1JourneyTag, normalizeCompanyDisplayName } from "@/src/core/services/nr1-journey.service";
import { normalizeText } from "@/src/core/utils/normalize";
import type {
  ClienteEtapa,
  ClienteEtapaStatus,
  ClienteJornada,
  ClientePainel,
  ClientePesquisa,
  ClienteServico,
  ClienteUnidade,
  ClienteUnidadeStatus,
} from "@/src/types/cliente";
import type { DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";

// O painel do cliente sai dos cards do Pipefy e das avaliações do COPSOQ:
//   card pai (rootCardId)   = a unidade; a criação dele é a solicitação;
//   card filho (linha)      = o serviço (AEP, AET, Mapeamento); as regras da jornada leem a fase,
//                             os campos e os anexos dele (aep-fatos.service);
//   card neto (COPSOQ)      = a pesquisa; o status e as datas vêm só da API do COPSOQ. Card de pesquisa
//                             sem avaliação no COPSOQ é erro.

const SERVICOS: Record<TipoComLaudo, { label: string; sigla: string }> = {
  AEP: { label: "Avaliação Ergonômica Preliminar", sigla: "AEP" },
  AET: { label: "Análise Ergonômica do Trabalho", sigla: "AET" },
  "MAPEAMENTO PSIC.": { label: "Mapeamento Psicossocial", sigla: "MAP" },
};
const ORDEM_DOS_SERVICOS: TipoComLaudo[] = ["AEP", "AET", "MAPEAMENTO PSIC."];

// Tipo do filho pelos campos do próprio card: "Serviço Solicitado - RDT" e "Serviço Solicitado -
// Mapeamento Psicossocial (NR1)" dizem se é RDT ou Mapeamento; "Objetivo da análise" separa AEP
// ("Avaliação Ergonômica Preliminar – AEP") de AET ("Análise Ergonômica do Trabalho – AET"). Só sem
// esses campos vale o `tipoDemanda` da linha, que o sync deduz do texto dos campos e erra filho de RDT,
// de Mapeamento e AEP marcada como AET. Filho de RDT não é serviço do painel do cliente; o que não tem
// regra própria segue a da AEP.
export function tipoDoFilho(row: Pick<DashboardRow, "tipoDemanda">, card: CardDoPipefy | undefined): TipoComLaudo | "RDT" {
  if (card && campoPreenchido(card, CAMPO.servicoRdt)) return "RDT";
  if (card && campoPreenchido(card, CAMPO.servicoMapeamento)) return "MAPEAMENTO PSIC.";
  const objetivo = normalizeText(card?.campos[CAMPO.objetivoDaAnalise]?.valor);
  if (/\baep\b|preliminar/.test(objetivo)) return "AEP";
  if (/\baet\b|analise ergonomica do trabalho/.test(objetivo)) return "AET";
  if (row.tipoDemanda === "RDT") return "RDT";
  if (row.tipoDemanda === "AET") return "AET";
  if (row.tipoDemanda === "MAPEAMENTO PSIC.") return "MAPEAMENTO PSIC.";
  return "AEP";
}

// Unidades chegam como "BARU ANDES (BARU)": dentro do próprio grupo o sufixo só repete o nome dele.
function nomeUnidade(empresa: string, grupo: string) {
  const nome = normalizeCompanyDisplayName(empresa);
  const match = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(nome);
  if (!match) return nome;
  const sufixo = normalizeText(match[2]);
  const grupoKey = normalizeText(grupo);
  return sufixo && (grupoKey.includes(sufixo) || sufixo.includes(grupoKey)) ? match[1].trim() : nome;
}

// Card do filho como o snapshot guarda; sem ele em dashboard_pipefy_cards, a linha dá fase e histórico.
function cardDoFilho(row: DashboardRow, cards: Record<string, CardDoPipefy>): CardDoPipefy {
  return (
    cards[row.id] ?? {
      id: row.id,
      faseAtual: row.faseAtual,
      criadoEm: null,
      fases: (row.phasesHistory ?? []).map((fase) => ({
        nome: fase.phase?.name ?? "",
        entrada: fase.firstTimeIn ?? null,
        ultimaEntrada: null,
        saida: fase.lastTimeOut ?? null,
      })),
      campos: {},
    }
  );
}

// Entre os filhos do mesmo serviço, vale o que não está arquivado e, entre eles, o mais novo.
function filhoPrincipal(filhos: DashboardRow[], cards: Record<string, CardDoPipefy>) {
  const arquivado = (row: DashboardRow) => normalizeText(row.faseAtual).includes("arquivo");
  return [...filhos].sort(
    (a, b) =>
      Number(arquivado(a)) - Number(arquivado(b)) ||
      String(cards[b.id]?.criadoEm ?? b.id).localeCompare(String(cards[a.id]?.criadoEm ?? a.id)),
  )[0];
}

// Pesquisa do filho: o neto ligado a ele no Pipefy. Arquivada sem quórum ou sem o laudo anexado é
// desconsiderada (pesquisaConta). Entre as que contam, a não arquivada mais nova.
function pesquisaDoFilho(
  filho: DashboardRow,
  card: CardDoPipefy,
  tipo: TipoComLaudo,
  itens: PesquisaSnapshotItem[],
  avaliacoes: Map<string, AvaliacaoCopsoq>,
) {
  const status = (item: PesquisaSnapshotItem) => avaliacoes.get(item.id)?.status ?? null;
  return (
    itens
      .filter((item) => item.parentIds.includes(filho.id) || filho.relatedCopsoqCardIds.includes(item.id))
      .filter((item) => pesquisaConta(avaliacoes.get(item.id) ?? null, card, tipo))
      .sort((a, b) => Number(status(a) === "arquivado") - Number(status(b) === "arquivado") || Number(b.id) - Number(a.id))[0] ?? null
  );
}

// Etapas da pesquisa na ótica do cliente, pelo status do COPSOQ: coleta, análise e encerramento.
function pesquisaDoCliente(item: PesquisaSnapshotItem, fatos: AepFatos, avaliacao: AvaliacaoCopsoq | null, sigla: string): ClientePesquisa {
  const { questionario } = fatos;
  const finalizada = questionario.finalizado;
  const analise = avaliacao?.status === "em_avaliacao";
  const coleta: ClienteEtapaStatus = questionario.estado === "em_coleta" ? "atual" : questionario.estado === "concluido" ? "concluida" : "pendente";
  const etapas: ClienteEtapa[] = [
    { id: "em-pesquisa", label: "Coleta de respostas", status: coleta, inicio: questionario.enviadoEm, fim: questionario.concluidoEm },
    {
      id: "analise",
      label: "Análise dos resultados",
      status: finalizada ? "concluida" : analise ? "atual" : "pendente",
      inicio: analise || finalizada ? questionario.concluidoEm : null,
      fim: null,
    },
    { id: "finalizado", label: "Encerramento", status: finalizada ? "concluida" : "pendente", inicio: null, fim: null },
  ];
  const atual = etapas.find((etapa) => etapa.status === "atual");
  return {
    id: item.id,
    tipo: sigla,
    status: finalizada ? "concluida" : atual ? "atual" : "pendente",
    faseLabel: atual?.label ?? (finalizada ? "Pesquisa finalizada" : "Aguardando envio"),
    coletaAberta: questionario.estado === "em_coleta",
    inicioColeta: questionario.enviadoEm,
    etapas,
    quorum: item.quorumData ? quorumDoCopsoq(item.quorumData) : null,
  };
}

function statusDoServico(jornada: ClienteJornada): ClienteEtapaStatus {
  if (jornada.situacao === "concluida") return "concluida";
  return jornada.situacao === "nao_iniciada" ? "pendente" : "atual";
}

const STATUS_DA_UNIDADE: Record<ClienteJornada["situacao"], ClienteUnidadeStatus> = {
  concluida: "concluida",
  nao_iniciada: "a_iniciar",
  aguardando_cliente: "em_andamento",
  com_brmed: "em_andamento",
};
const STATUS_ORDER: Record<ClienteUnidadeStatus, number> = { em_andamento: 0, a_iniciar: 1, concluida: 2 };

export function buildClientePainel({
  rows,
  pesquisaItems,
  cards = {},
  avaliacoes = new Map(),
  grupo,
  atualizadoEm,
  agora = Date.now(),
}: {
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
  // Cards pai e filho de dashboard_pipefy_cards: fase, histórico e os campos que as regras leem.
  cards?: Record<string, CardDoPipefy>;
  // Avaliações do grupo na API do COPSOQ, por id.
  avaliacoes?: Map<string, AvaliacaoCopsoq>;
  grupo: string;
  atualizadoEm: string | null;
  agora?: number;
}): ClientePainel {
  const grupoKey = normalizeText(grupo);
  const grupoRows = rows.filter((row) => normalizeText(row.grupoEmpresa) === grupoKey);
  // Pesquisa só entra ligada a um card do pipe SST do grupo (filho ou pai). Sem pai no Pipefy é teste.
  const grupoCardIds = new Set(grupoRows.flatMap((row) => [row.id, row.rootCardId].filter(Boolean)));
  const grupoItems = pesquisaItems.filter((item) => item.parentIds.some((id) => grupoCardIds.has(id)));

  const porPai = new Map<string, DashboardRow[]>();
  for (const row of grupoRows) {
    const pai = row.rootCardId || row.id;
    porPai.set(pai, [...(porPai.get(pai) ?? []), row]);
  }

  const unidades: ClienteUnidade[] = [];
  for (const [pai, filhos] of porPai) {
    if (!filhos.some(isNr1JourneyTag)) continue;
    const solicitadaEm = cards[pai]?.criadoEm ?? null;

    const servicos = ORDEM_DOS_SERVICOS.flatMap((tipo) => {
      const doTipo = filhos.filter((row) => tipoDoFilho(row, cards[row.id]) === tipo);
      if (doTipo.length === 0) return [];
      const filho = filhoPrincipal(doTipo, cards);
      const card = cardDoFilho(filho, cards);
      const item = pesquisaDoFilho(filho, card, tipo, grupoItems, avaliacoes);
      const avaliacao = item ? (avaliacoes.get(item.id) ?? null) : null;
      const fatos = fatosDaAep({ filho: card, tipo, solicitadaEm, temPesquisa: Boolean(item), avaliacao, agora });
      const pesquisa = item ? pesquisaDoCliente(item, fatos, avaliacao, SERVICOS[tipo].sigla) : null;
      const desdeDaVisita = card.fases.find((fase) => normalizeText(fase.nome).includes("agendamento de visita"))?.entrada ?? null;
      const jornada = jornadaDaUnidade({ fatos, quorum: pesquisa?.quorum ?? null, desdeDaVisita, agora });
      const servico: ClienteServico = {
        tipo,
        label: SERVICOS[tipo].label,
        sigla: SERVICOS[tipo].sigla,
        status: statusDoServico(jornada),
        etapas: jornada.etapas.map(({ id, label, status, inicio, fim }) => ({ id, label, status, inicio, fim })),
        pesquisa,
      };
      return [{ servico, jornada, filho }];
    });
    // Unidade só com filho de RDT não é jornada do painel do cliente.
    if (servicos.length === 0) continue;

    const principal = servicos[0];
    const { jornada } = principal;
    const etapas = jornada.etapas;
    const atual = etapas.find((etapa) => etapa.status === "atual");
    const inicios = filhos.map((row) => dataDoPipefy(row.dataInicioFluxo)).filter((data): data is string => Boolean(data)).sort();
    unidades.push({
      id: pai,
      nome: nomeUnidade(principal.filho.empresa, grupo),
      status: STATUS_DA_UNIDADE[jornada.situacao],
      servicoContratado: servicos.map((item) => item.servico.sigla).join(" + "),
      inicio: solicitadaEm ?? inicios[0] ?? null,
      etapaAtual: atual ? `${atual.label} · ${principal.servico.sigla}` : null,
      proximaEtapa: jornada.situacao === "concluida" ? null : (etapas.find((etapa) => etapa.status === "pendente")?.label ?? null),
      progresso: Math.round((etapas.filter((etapa) => etapa.status === "concluida").length / etapas.length) * 100),
      servicos: servicos.map((item) => item.servico),
      pesquisaEmColeta: servicos.map((item) => item.servico.pesquisa).find((pesquisa) => pesquisa?.coletaAberta) ?? null,
      jornada,
    });
  }

  const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
  unidades.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || collator.compare(a.nome, b.nome));
  return { grupo, atualizadoEm, unidades };
}

// Recorte do painel pelo acesso do e-mail: só as unidades cadastradas, pelo nome. Vazio = o grupo
// inteiro. Pelo nome e não pelo id: o id é o card raiz do Pipefy, e cada demanda nova da mesma
// empresa nasce com outro card.
export function recortarUnidades(painel: ClientePainel, unidades: string[]): ClientePainel {
  if (unidades.length === 0) return painel;
  const permitidas = new Set(unidades.map(normalizeText));
  return { ...painel, unidades: painel.unidades.filter((unidade) => permitidas.has(normalizeText(unidade.nome))) };
}
