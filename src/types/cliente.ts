// Visão do painel do cliente. É montada no servidor a partir do snapshot interno
// e só carrega o que o cliente pode ver: nada de gestor/responsável, IDs do
// Pipefy, SLA, dias na fase ou motivo de atraso.

export type ClienteEtapaStatus = "concluida" | "atual" | "pendente";

export type ClienteUnidadeStatus = "em_andamento" | "concluida" | "a_iniciar";

export type ClienteEtapa = {
  id: string;
  label: string;
  status: ClienteEtapaStatus;
  inicio: string | null;
  fim: string | null;
};

export type ClienteQuorumGhe = {
  nome: string;
  setores: string[];
  respostas: number;
  meta: number;
  colaboradores: number;
  atingido: boolean;
};

export type ClienteQuorum = {
  atingido: boolean;
  percentual: number;
  respostasConsideradas: number;
  respostasNecessarias: number;
  totalRespostas: number;
  totalColaboradores: number;
  ghes: ClienteQuorumGhe[];
};

export type ClientePesquisa = {
  // Avaliação na API COPSOQ (= card da pesquisa). É o que a aba de participantes consulta.
  id: string;
  tipo: string;
  status: ClienteEtapaStatus;
  faseLabel: string;
  coletaAberta: boolean;
  inicioColeta: string | null;
  etapas: ClienteEtapa[];
  quorum: ClienteQuorum | null;
};

export type ClienteServico = {
  tipo: string;
  label: string;
  sigla: string;
  status: ClienteEtapaStatus;
  etapas: ClienteEtapa[];
  pesquisa: ClientePesquisa | null;
};

// Jornada da AEP na ótica do cliente: com quem está, o que depende dele e quando a
// AEP é entregue. A AEP só é entregue na apresentação; não há marco de "AEP pronta".
export type ClienteResponsavel = "cliente" | "brmed";

export type ClienteSituacao = "nao_iniciada" | "aguardando_cliente" | "com_brmed" | "concluida";

export type ClienteAtividadeTipo = "visita" | "questionario" | "apresentacao";

export type ClienteAtividade = {
  tipo: ClienteAtividadeTipo;
  // Etiqueta curta, no lugar de "com quem está" (ex.: "Engajar participantes").
  etiqueta: string;
  titulo: string;
  desde: string | null;
};

export type ClienteEntrega = {
  tipo: "prevista" | "aguardando" | "entregue" | "nao_iniciada" | "em_definicao";
  // "Previsto para 21/11", "Aguardando quórum mínimo", "Entregue"...
  label: string;
  data: string | null;
};

export type ClienteJornadaEtapa = {
  id: "solicitacao" | "visita" | "questionario" | "elaboracao" | "apresentacao";
  label: string;
  responsavel: ClienteResponsavel;
  status: ClienteEtapaStatus;
  inicio: string | null;
  fim: string | null;
};

// Uma visita técnica da demanda. A segurança pode pedir outras depois da primeira (após o
// questionário, entre a elaboração e a apresentação...): só uma fica em aberto por vez.
export type ClienteVisitaStatus = "a_agendar" | "aguardando_cliente" | "marcada" | "realizada";

export type ClienteVisita = {
  numero: number;
  status: ClienteVisitaStatus;
  // Data confirmada (marcada ou realizada).
  data: string | null;
  // Datas sugeridas pela BR MED enquanto o cliente escolhe.
  opcoes: string[];
};

// Datas que o cliente pode escolher agora. `versao` volta na escolha: se a BR MED trocou as
// opções nesse meio-tempo, a Jornada recusa (409) em vez de confirmar uma data que já não vale.
export type ClienteEscolha = {
  versao: number;
  opcoes: Array<{ id: string; inicio: string; fim: string | null }>;
};

export type ClienteJornada = {
  situacao: ClienteSituacao;
  // Atividade principal do cliente em aberto (a primeira de `atividades`). Tem precedência
  // sobre qualquer frente da BR MED em paralelo.
  atividade: ClienteAtividade | null;
  // Todas as atividades do cliente em aberto: visita e questionário podem estar pendentes juntos.
  atividades: ClienteAtividade[];
  // Texto da coluna "Ação".
  acao: string;
  entrega: ClienteEntrega;
  etapas: ClienteJornadaEtapa[];
  visitaEm: string | null;
  // Opcional enquanto houver projeção antiga na Jornada (sem a lista de visitas).
  visitas?: ClienteVisita[];
  escolha?: { visita: ClienteEscolha | null; apresentacao: ClienteEscolha | null };
  apresentacaoEm: string | null;
  quorumEm: string | null;
  // Quando o questionário sai, enquanto está agendado: a data que o suporte aprovou (ou a sugerida
  // pelo cliente), ou a véspera da visita quando o suporte deixou o envio acompanhar a visita.
  questionarioPrevistoEm?: string | null;
};

export type ClienteUnidade = {
  id: string;
  nome: string;
  status: ClienteUnidadeStatus;
  servicoContratado: string;
  inicio: string | null;
  etapaAtual: string | null;
  proximaEtapa: string | null;
  progresso: number;
  servicos: ClienteServico[];
  pesquisaEmColeta: ClientePesquisa | null;
  jornada: ClienteJornada;
};

// Pedido de avaliação que o suporte ainda não aprovou. Aprovado, vira uma unidade em `unidades`.
export type ClienteSolicitacao = {
  id: string;
  unidade: string;
  status: "aguardando_brmed" | "recusada";
  enviadaEm: string;
  inicioSugerido: string | null;
  disparoSugerido: string | null;
  planilha: string;
  participantes: number | null;
  motivoRecusa: string | null;
  decididaEm: string | null;
};

export type ClientePainel = {
  grupo: string;
  atualizadoEm: string | null;
  unidades: ClienteUnidade[];
  // Ausente em painéis gravados antes das solicitações entrarem na home.
  solicitacoes?: ClienteSolicitacao[];
};

// Convite: "recebido" quando alguma mensagem chegou; "nao_entregue" quando saiu e
// voltou (contato errado); "nao_enviado" quando nunca saiu; null quando a API não
// tem como afirmar.
export type ClienteConvite = "recebido" | "nao_entregue" | "nao_enviado" | null;

export type ClienteParticipante = {
  id: string;
  nome: string;
  ghe: string | null;
  setor: string | null;
  cargo: string | null;
  respondeu: boolean;
  convite: ClienteConvite;
};

// Evento da linha do tempo detalhada ("Com quem está cada etapa"). `fonte` diz de onde a
// data vem; `sem_registro` marca o que aconteceu (ou acontece) mas ainda não é gravado em
// lugar nenhum: `lacuna` aponta o item em docs/painel-cliente-lacunas-de-dados.md.
export type ClienteEventoFonte = "pipefy" | "copsoq" | "calculado" | "sem_registro";

export type ClienteEvento = {
  id: string;
  titulo: string;
  responsavel: ClienteResponsavel;
  estado: "feito" | "agora" | "pendente";
  data: string | null;
  detalhe: string | null;
  fonte: ClienteEventoFonte;
  lacuna: string | null;
};
