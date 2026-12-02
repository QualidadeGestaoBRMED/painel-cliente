import "server-only";

import { avaliacoesParaAJornada, listarParticipantes, quorunsAoVivo } from "@/src/fontes/copsoq/api";
import type { AvaliacaoCopsoq, ParticipanteListItem, QuorumData } from "@/src/fontes/copsoq/tipos";

export { CopsoqApiError } from "@/src/fontes/copsoq/api";

// O que o painel precisa do COPSOQ (API v2 do questionário).
export interface FonteCopsoq {
  // Avaliações do grupo por id (status, criação, quórum atingido), com cache curto.
  avaliacoes(grupoId: string): Promise<Map<string, AvaliacaoCopsoq>>;
  // Quórum ao vivo por GHE e setor de cada avaliação, com cache curto; as que falharem ficam de fora.
  quoruns(avaliacaoIds: string[]): Promise<Map<string, QuorumData>>;
  participantes(avaliacaoId: string): Promise<ParticipanteListItem[]>;
}

export const copsoq: FonteCopsoq = {
  avaliacoes: avaliacoesParaAJornada,
  quoruns: quorunsAoVivo,
  participantes: listarParticipantes,
};
