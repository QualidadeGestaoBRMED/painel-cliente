import { CAMPO, campoPreenchido, dataDoPipefy, fatosDaAep, pesquisaConta, type AepFatos, type TipoComLaudo } from "@/src/modulos/painel/dominio/aep-fatos";
import type { AvaliacaoCopsoq, QuorumData } from "@/src/fontes/copsoq/tipos";
import type { CardDoPipefy, EmpresaBrNet } from "@/src/fontes/pipefy/tipos";
import { jornadaDaUnidade } from "@/src/modulos/painel/dominio/jornada";
import { quorumDoCopsoq } from "@/src/modulos/painel/dominio/quorum";
import { isNr1JourneyTag, normalizeCompanyDisplayName } from "@/src/modulos/painel/dominio/nr1";
import { normalizeText } from "@/src/compartilhado/normalize";
import type {
  ClienteEtapa,
  ClienteEtapaStatus,
  ClienteJornada,
  ClientePainel,
  ClientePesquisa,
  ClienteServico,
  ClienteUnidade,
  ClienteUnidadeStatus,
} from "@/src/modulos/painel/tipos";
import type { DashboardRow, PesquisaSnapshotItem } from "@/src/fontes/pipefy/tipos";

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
// `quorum`: o do COPSOQ ao vivo; sem ele (COPSOQ fora, ou pesquisa ainda agendada), a pesquisa vai sem quórum.
function pesquisaDoCliente(
  item: PesquisaSnapshotItem,
  fatos: AepFatos,
  avaliacao: AvaliacaoCopsoq | null,
  quorum: QuorumData | null,
  sigla: string,
): ClientePesquisa {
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
    quorum: quorum ? quorumDoCopsoq(quorum) : null,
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

// Um serviço da unidade (o filho principal de um tipo) com tudo o que foi lido para montá-lo. A auditoria
// usa o mesmo material que o painel, para os dois nunca discordarem.
export type ServicoAnalisado = {
  tipo: TipoComLaudo;
  filho: DashboardRow;
  card: CardDoPipefy;
  // O filho existe em dashboard_pipefy_cards (sem ele, as regras rodam só com a linha).
  cardNoSnapshot: boolean;
  // Netos ligados ao filho; `pesquisa` é o que conta, `descartadas` os arquivados sem laudo.
  ligadas: PesquisaSnapshotItem[];
  descartadas: PesquisaSnapshotItem[];
  pesquisa: PesquisaSnapshotItem | null;
  avaliacao: AvaliacaoCopsoq | null;
  fatos: AepFatos;
  jornada: ClienteJornada;
  servico: ClienteServico;
  // Card filho no arquivo sem a AEP ter sido entregue: fica fora do painel do cliente e vai para a
  // auditoria (sem_inicio: nem começou; sem_entrega: parou no meio). Arquivado depois de entregue segue
  // valendo: a entrega vem do histórico de fases, não da fase atual.
  arquivado: "sem_inicio" | "sem_entrega" | null;
};

export type UnidadeAnalisada = {
  pai: string;
  cardPai: CardDoPipefy | null;
  // Empresa do BR NET do card pai (null: campo "[New] Informar a empresa (BR NET)" vazio).
  empresa: EmpresaBrNet | null;
  filhos: DashboardRow[];
  // O card pai ainda não tem card filho: a unidade aparece como não iniciada, sem jornada.
  semFilho: boolean;
  // O card pai está no arquivo. Sem filho, a demanda foi cancelada e a unidade sai do painel.
  paiArquivado: boolean;
  servicos: ServicoAnalisado[];
  // A unidade como o cliente vê; null quando não há serviço (só filho de RDT, só serviço arquivado
  // sem entrega, ou card pai arquivado sem filho).
  unidade: ClienteUnidade | null;
};

export type AnaliseDoGrupo = { grupo: string; atualizadoEm: string | null; unidades: UnidadeAnalisada[] };

export type EntradaDoGrupo = {
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
  // Cards pai e filho de dashboard_pipefy_cards: fase, histórico e os campos que as regras leem.
  cards?: Record<string, CardDoPipefy>;
  // Avaliações do grupo na API do COPSOQ, por id.
  avaliacoes?: Map<string, AvaliacaoCopsoq>;
  // Quórum ao vivo do COPSOQ por avaliação (o snapshot não é fonte de quórum).
  quoruns?: Map<string, QuorumData>;
  // Empresa do BR NET de cada card pai.
  empresas?: Map<string, EmpresaBrNet | null>;
  grupo: string;
  atualizadoEm: string | null;
  agora?: number;
};

// Campos dos cards que a montagem lê (o card inteiro é grande).
export const CAMPOS_LIDOS = [
  CAMPO.visitaExterna,
  CAMPO.dataDaVisita,
  CAMPO.relatorioDaVisita,
  CAMPO.documentoSeguranca,
  CAMPO.servicoRdt,
  CAMPO.servicoMapeamento,
  CAMPO.objetivoDaAnalise,
  ...Object.values(CAMPO.laudo),
];

export function analisarGrupo({
  rows,
  pesquisaItems,
  cards = {},
  avaliacoes = new Map(),
  quoruns = new Map(),
  empresas = new Map(),
  grupo,
  atualizadoEm,
  agora = Date.now(),
}: EntradaDoGrupo): AnaliseDoGrupo {
  // As linhas já chegam só dos cards pai do grupo (pelo group_id do BR NET).
  const grupoRows = rows;
  // Pesquisa só entra ligada a um card do pipe SST do grupo (filho ou pai). Sem pai no Pipefy, não é do grupo.
  const grupoCardIds = new Set(grupoRows.flatMap((row) => [row.id, row.rootCardId].filter(Boolean)));
  const grupoItems = pesquisaItems.filter((item) => item.parentIds.some((id) => grupoCardIds.has(id)));

  const porPai = new Map<string, DashboardRow[]>();
  for (const row of grupoRows) {
    const pai = row.rootCardId || row.id;
    porPai.set(pai, [...(porPai.get(pai) ?? []), row]);
  }

  const unidades: UnidadeAnalisada[] = [];
  for (const [pai, linhas] of porPai) {
    if (!linhas.some(isNr1JourneyTag)) continue;
    const cardPai = cards[pai] ?? null;
    const solicitadaEm = cardPai?.criadoEm ?? null;
    // Pai sem filho chega como uma linha dele mesmo: não é serviço, e nada é lido dela além do nome.
    const filhos = linhas.filter((row) => row.id !== pai);

    const servicos = ORDEM_DOS_SERVICOS.flatMap((tipo): ServicoAnalisado[] => {
      const doTipo = filhos.filter((row) => tipoDoFilho(row, cards[row.id]) === tipo);
      if (doTipo.length === 0) return [];
      const filho = filhoPrincipal(doTipo, cards);
      const card = cardDoFilho(filho, cards);
      const ligadas = grupoItems.filter((item) => item.parentIds.includes(filho.id) || filho.relatedCopsoqCardIds.includes(item.id));
      const descartadas = ligadas.filter((item) => !pesquisaConta(avaliacoes.get(item.id) ?? null, card, tipo));
      const item = pesquisaDoFilho(filho, card, tipo, grupoItems, avaliacoes);
      const avaliacao = item ? (avaliacoes.get(item.id) ?? null) : null;
      const fatos = fatosDaAep({ filho: card, tipo, solicitadaEm, temPesquisa: Boolean(item), avaliacao, agora });
      const pesquisa = item ? pesquisaDoCliente(item, fatos, avaliacao, quoruns.get(item.id) ?? null, SERVICOS[tipo].sigla) : null;
      const desdeDaVisita = card.fases.find((fase) => normalizeText(fase.nome).includes("agendamento de visita"))?.entrada ?? null;
      const jornada = jornadaDaUnidade({ fatos, quorum: pesquisa?.quorum ?? null, desdeDaVisita });
      const servico: ClienteServico = {
        tipo,
        label: SERVICOS[tipo].label,
        sigla: SERVICOS[tipo].sigla,
        status: statusDoServico(jornada),
        etapas: jornada.etapas.map(({ id, label, status, inicio, fim }) => ({ id, label, status, inicio, fim })),
        pesquisa,
      };
      const noArquivo = normalizeText(card.faseAtual ?? filho.faseAtual).includes("arquivo") && jornada.situacao !== "concluida";
      const arquivado = noArquivo ? (jornada.situacao === "nao_iniciada" ? "sem_inicio" : "sem_entrega") : null;
      return [{ tipo, filho, card, cardNoSnapshot: Boolean(cards[filho.id]), ligadas, descartadas, pesquisa: item, avaliacao, fatos, jornada, servico, arquivado }];
    });

    const empresa = empresas.get(pai) ?? null;
    const noPainel = servicos.filter((item) => !item.arquivado);
    const semFilho = filhos.length === 0;
    const linhaDoPai = linhas.find((row) => row.id === pai);
    const paiArquivado = normalizeText(cardPai?.faseAtual ?? linhaDoPai?.faseAtual).includes("arquivo");
    unidades.push({
      pai,
      cardPai,
      empresa,
      filhos,
      semFilho,
      paiArquivado,
      servicos,
      unidade: semFilho
        ? paiArquivado
          ? null
          : unidadeSemFilho(pai, grupo, empresa, linhas[0], solicitadaEm)
        : noPainel.length > 0
          ? unidadeDoCliente(pai, grupo, empresa, filhos, solicitadaEm, noPainel)
          : null,
    });
  }
  return { grupo, atualizadoEm, unidades };
}

// Demanda que ainda não virou serviço (card pai sem filho): aparece ao cliente como não iniciada,
// sem jornada nem pendência. Do card pai só vêm o nome e a data da solicitação.
const SEM_FATOS: AepFatos = {
  solicitadaEm: null,
  visita: { estado: "sem_visita", data: null, escolhidaEm: null, dataPorConfirmar: false, contradizSemVisita: false },
  questionario: { estado: "nao_disparado", enviadoEm: null, quorumEm: null, concluidoEm: null, finalizado: false },
  elaboracao: { estado: "aguardando", inicio: null, fim: null, pendencias: [] },
  entrega: { entregue: false, em: null },
};

function unidadeSemFilho(pai: string, grupo: string, empresa: EmpresaBrNet | null, linha: DashboardRow, solicitadaEm: string | null): ClienteUnidade {
  const jornada = jornadaDaUnidade({ fatos: { ...SEM_FATOS, solicitadaEm }, quorum: null });
  return {
    id: pai,
    nome: nomeUnidade(empresa?.empresaNome ?? linha.empresa, grupo),
    empresaId: empresa?.empresaId ?? null,
    status: STATUS_DA_UNIDADE.nao_iniciada,
    servicoContratado: "Em definição",
    inicio: solicitadaEm,
    etapaAtual: null,
    proximaEtapa: null,
    progresso: 0,
    servicos: [],
    pesquisaEmColeta: null,
    jornada,
  };
}

function unidadeDoCliente(
  pai: string,
  grupo: string,
  empresa: EmpresaBrNet | null,
  filhos: DashboardRow[],
  solicitadaEm: string | null,
  servicos: ServicoAnalisado[],
): ClienteUnidade {
  const principal = servicos[0];
  const { jornada } = principal;
  const etapas = jornada.etapas;
  const atual = etapas.find((etapa) => etapa.status === "atual");
  const inicios = filhos.map((row) => dataDoPipefy(row.dataInicioFluxo)).filter((data): data is string => Boolean(data)).sort();
  return {
    id: pai,
    // Nome e id da empresa no BR NET; sem o registro, o nome do card.
    nome: nomeUnidade(empresa?.empresaNome ?? principal.filho.empresa, grupo),
    empresaId: empresa?.empresaId ?? null,
    status: STATUS_DA_UNIDADE[jornada.situacao],
    servicoContratado: servicos.map((item) => item.servico.sigla).join(" + "),
    inicio: solicitadaEm ?? inicios[0] ?? null,
    etapaAtual: atual ? `${atual.label} · ${principal.servico.sigla}` : null,
    proximaEtapa: jornada.situacao === "concluida" ? null : (etapas.find((etapa) => etapa.status === "pendente")?.label ?? null),
    progresso: Math.round((etapas.filter((etapa) => etapa.status === "concluida").length / etapas.length) * 100),
    servicos: servicos.map((item) => item.servico),
    pesquisaEmColeta: servicos.map((item) => item.servico.pesquisa).find((pesquisa) => pesquisa?.coletaAberta) ?? null,
    jornada,
  };
}

// O painel que o cliente vê: as unidades com serviço, em ordem de situação e nome.
export function painelDaAnalise(analise: AnaliseDoGrupo): ClientePainel {
  const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
  const unidades = analise.unidades
    .flatMap((item) => (item.unidade ? [item.unidade] : []))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || collator.compare(a.nome, b.nome));
  return { grupo: analise.grupo, atualizadoEm: analise.atualizadoEm, unidades };
}

export function buildClientePainel(entrada: EntradaDoGrupo): ClientePainel {
  return painelDaAnalise(analisarGrupo(entrada));
}

// Recorte do painel pelo acesso do e-mail: só as unidades das empresas cadastradas (empresa_id do BR NET),
// todas as demandas de cada uma. Vazio = o grupo inteiro.
export function recortarUnidades(painel: ClientePainel, empresas: string[]): ClientePainel {
  if (empresas.length === 0) return painel;
  const permitidas = new Set(empresas);
  return { ...painel, unidades: painel.unidades.filter((unidade) => unidade.empresaId && permitidas.has(unidade.empresaId)) };
}
