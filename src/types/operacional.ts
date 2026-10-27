import type { ClienteSituacao, ClienteUnidade } from "@/src/types/cliente";

// Painel operacional (equipe BR MED). A visão geral vem pronta da Jornada
// (`GET /v1/staff/overview`): cada grupo com as mesmas unidades da home do cliente.

export type OperacionalGrupo = {
  // Id do grupo no BR NET: é o que abre a visão do cliente (`/?grupo=`).
  id: string;
  nome: string;
  atualizadoEm: string | null;
  porSituacao: Record<ClienteSituacao, number>;
  pendenciasCliente: number;
  pendenciaMaisAntiga: string | null;
  solicitacoesAguardando: number;
  unidades: ClienteUnidade[];
};

export type OperacionalSolicitacaoStatus = "sent" | "accepted" | "rejected";

// Linha da fila do suporte, como a Jornada devolve (`GET /v1/staff/requests`).
export type OperacionalSolicitacao = {
  id: string;
  brnet_group_id: string;
  group_name: string;
  unit_name: string;
  start_suggested_for: string | null;
  dispatch_suggested_at: string | null;
  rejection_reason: string | null;
  requested_by: string;
  created_at: string;
  roster_name: string;
  // Contagem por status do `validar-planilha` do COPSOQ; `bloqueado` não entra na campanha.
  summary: Record<string, number> | null;
  demand_id: string | null;
};
