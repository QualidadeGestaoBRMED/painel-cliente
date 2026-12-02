// Participantes da API COPSOQ (`GET /api/v2/participante/{avaliacao_id}`), em snake_case como o
// contrato HTTP.

export type ParticipanteCanal = "email" | "whatsapp";

// Situação da ÚLTIMA mensagem de um canal (contrato do histórico, §Vocabulários).
// `| (string & {})` não é enfeite: o contrato diz que valor novo pode aparecer sem
// versionar a API, então o tipo mantém o autocomplete dos conhecidos e continua
// aceitando o que não conhecemos. Consequência prática: nada de `switch`
// exaustivo — o painel decide por conjunto (`STATUS_*` em
// participante-envio.service.ts) e cai num caminho neutro no que sobrar.
export type ParticipanteNotificacaoStatus =
  | "NOT_SENT"
  | "PENDING"
  | "SENT"
  | "DELIVERED"
  | "TEMPORARY_FAILURE"
  | "PERMANENT_FAILURE"
  | "REJECTED"
  | (string & {});

// Por que falhou, vocabulário estável — mesma regra de string aberta.
export type ParticipanteFailureCode =
  | "invalid_address"
  | "mailbox_unavailable"
  | "blocked_by_recipient"
  | "blocked_by_provider"
  | "expired"
  | "no_contact"
  | "channel_unavailable"
  | "transport_error"
  | (string & {});

// Um item por canal já usado. `retriable` e `failure_message` são derivados de
// `status`/`failure_code` na borda da API — não podem divergir deles, e o painel
// ramifica pelo código, não pelo texto.
export type ParticipanteNotificacao = {
  channel: ParticipanteCanal | (string & {});
  status: ParticipanteNotificacaoStatus;
  status_at?: string | null;
  retriable?: boolean | null;
  failure_code?: ParticipanteFailureCode | null;
  failure_message?: string | null;
};

// `dt` = campanha por link individual; `cpf`/`passaporte` = campanha por
// CPF (a API detecta CPF vs passaporte pela estrutura do valor).
export type ParticipanteIdentifierType = "dt" | "cpf" | "passaporte";

export type Participante = {
  id: string;
  avaliacao_id: number;
  identifier_type: ParticipanteIdentifierType;
  name: string | null;
  document: string | null;
  email: string | null;
  phone: string | null;
  // Código de agrupamento, não número: "01", "1.A", "01.1.B".
  ghe: string | null;
  sector: string | null;
  role: string | null;
  channels: ParticipanteCanal[];
  active: boolean;
  created_at: string | null;
  updated_at: string | null;
};

// A listagem nunca devolve contato/documento completo: vem mascarada e com `responded`.
export type ParticipanteListItem = Omit<Participante, "document" | "email" | "phone" | "updated_at"> & {
  email_preview: string | null;
  phone_preview: string | null;
  document_preview: string | null;
  responded: boolean;
  updated_at?: string | null;
  // Quantas ORDENS de disparo alcançaram esta pessoa — número dela, não de cada
  // canal: uma rodada que saiu por e-mail e WhatsApp é um convite, não dois, e
  // rodada que não produziu mensagem nenhuma não conta. Não somar nada entre
  // canais para chegar nele. A leitura passa só por `contagemEnvios`; ausente = desconhecido.
  invites_sent?: number | null;
  // Situação da última mensagem de cada canal já usado. Lista vazia = nunca
  // notificada, que é diferente de "notificada e falhou"; campo ausente = a API
  // ainda não informa (aí o painel cai no `invites_sent`).
  //
  // É a ÚLTIMA, não a pior: reenvio novo é outra mensagem e começa a própria
  // escada, então o valor oscila entre rodadas de propósito — um bounce de três
  // semanas atrás não descreve o envio de hoje. Nada de guardar isto como
  // monotônico por pessoa.
  last_notification?: ParticipanteNotificacao[] | null;
  // `false` = a API não tem dado suficiente para afirmar "recebeu"/"não
  // recebeu" desta pessoa — avaliação criada antes de 22/06/2026, sem nenhum
  // registro de notificação. Ausente ou `true` = pode confiar no indicador
  // normalmente. `recebeuConvite` responde `null` (não "não recebeu") quando
  // vem `false`, para o subfiltro não afirmar algo que pode ser falso.
  coverage_reliable?: boolean;
};

export type StatusCopsoq = "agendada" | "em_andamento" | "em_avaliacao" | "finalizado" | "arquivado";

// Avaliação na API do COPSOQ (`/api/v2/avaliacoes`): o envio é a criação dela, e o fim da coleta, o quórum.
export type AvaliacaoCopsoq = {
  status: StatusCopsoq | null;
  criadaEm: string | null;
  quorumEm: string | null;
};

// Quórum por GHE (`GET /api/v2/cards/{id}/status-quorum?agrupamento=por_ghe&politica_amostragem=hibrida`):
// cada GHE com os setores somados, o mínimo do GHE e se ele chegou lá.
export type QuorumGhe = {
  total_colaboradores: number;
  respostas: number;
  minimo_requerido: number;
  quorum_atingido: boolean;
};

export type QuorumData = {
  avaliacao_id: number;
  quorum_atingido: boolean;
  total_vidas: number;
  total_respostas: number;
  respostas_por_ghe: Record<string, QuorumGhe>;
};

// Respostas por setor dentro de cada GHE (`status-quorum?agrupamento=por_ghe_setor`). Serve só para
// mostrar a participação de cada setor: o quórum da AEP é por GHE (QuorumData).
export type QuorumPorSetor = {
  respostas_por_ghe: Record<string, { setores: Array<{ setor: string; total_colaboradores: number; respostas: number }> }>;
};
