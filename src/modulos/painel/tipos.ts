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

// Participação de um setor dentro do GHE: quantos responderam sobre o total do setor.
export type ClienteSetor = { nome: string; respostas: number; colaboradores: number };

export type ClienteQuorumGhe = {
  nome: string;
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
// AEP é entregue. Depois da elaboração vem a entrega; não há etapa de apresentação.
export type ClienteResponsavel = "cliente" | "brmed";

export type ClienteSituacao = "nao_iniciada" | "aguardando_cliente" | "com_brmed" | "concluida";

export type ClienteAtividadeTipo = "visita" | "questionario";

export type ClienteAtividade = {
  tipo: ClienteAtividadeTipo;
  // Etiqueta curta, no lugar de "com quem está" (ex.: "Engajar participantes").
  etiqueta: string;
  titulo: string;
  desde: string | null;
};

export type ClienteEntrega = {
  // Sem previsão de data por enquanto: o cliente não recebe prazo de entrega.
  tipo: "aguardando" | "em_elaboracao" | "entregue" | "nao_iniciada";
  // "Aguardando quórum mínimo", "Em elaboração", "Entregue"...
  label: string;
  data: string | null;
};

export type ClienteJornadaEtapa = {
  id: "solicitacao" | "visita" | "questionario" | "elaboracao" | "entrega";
  label: string;
  responsavel: ClienteResponsavel;
  status: ClienteEtapaStatus;
  inicio: string | null;
  fim: string | null;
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
  // Data da visita (campo "Informar data inicial da realização da visita") e quando ela foi preenchida.
  visitaEm: string | null;
  visitaEscolhidaEm: string | null;
  // Quórum atingido, do COPSOQ.
  quorumEm: string | null;
  // Último envio (ou reenvio) do questionário aos colaboradores e quantos reenvios houve, lidos do
  // COPSOQ ao abrir a unidade. `reenvios` null: a API não informou.
  ultimoEnvioEm?: string | null;
  reenvios?: number | null;
};

export type ClienteUnidade = {
  // Card pai da demanda.
  id: string;
  nome: string;
  // Empresa no BR NET (do registro "DB - BR NET" do card pai); null quando o card não tem o campo.
  empresaId: string | null;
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

export type ClientePainel = {
  grupo: string;
  atualizadoEm: string | null;
  unidades: ClienteUnidade[];
};

// Item do sino do topo. Por enquanto, só o quórum atingido numa pesquisa.
export type ClienteNotificacao = {
  id: string;
  tipo: "quorum";
  unidadeId: string;
  unidade: string;
  em: string;
  lida: boolean;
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
// data vem; `sem_registro` marca o que aconteceu (ou acontece) mas não é gravado em lugar
// nenhum: `lacuna` aponta o item em docs/lacunas-do-snapshot.md.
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
