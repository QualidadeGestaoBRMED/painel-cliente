import "server-only";

import { avaliacoesParaAJornada, listarParticipantes, statusQuorum } from "@/src/fontes/copsoq/api";
import type { AvaliacaoCopsoq, ParticipanteListItem } from "@/src/fontes/copsoq/tipos";
import type { QuorumData } from "@/src/fontes/pipefy/tipos";

export { CopsoqApiError } from "@/src/fontes/copsoq/api";

// O que o painel precisa do COPSOQ (API v2 do questionário).
export interface FonteCopsoq {
  // Avaliações do grupo por id (status, criação, quórum atingido), com cache curto.
  avaliacoes(grupoId: string): Promise<Map<string, AvaliacaoCopsoq>>;
  quorum(avaliacaoId: string): Promise<QuorumData>;
  participantes(avaliacaoId: string): Promise<ParticipanteListItem[]>;
}

export const copsoq: FonteCopsoq = {
  avaliacoes: avaliacoesParaAJornada,
  quorum: statusQuorum,
  participantes: listarParticipantes,
};
