import "server-only";

import { avaliacoesParaAJornada, listarParticipantes, quorunsAoVivo, setoresDaAvaliacao } from "@/src/fontes/copsoq/api";
import type { AvaliacaoCopsoq, ParticipanteListItem, QuorumData, QuorumPorSetor } from "@/src/fontes/copsoq/tipos";

export { CopsoqApiError } from "@/src/fontes/copsoq/api";

// O que o painel precisa do COPSOQ (API v2 do questionário).
export interface FonteCopsoq {
  // Avaliações do grupo por id (status, criação, quórum atingido), com cache curto.
  avaliacoes(grupoId: string): Promise<Map<string, AvaliacaoCopsoq>>;
  // Quórum ao vivo por GHE de cada avaliação, com cache curto; as que falharem ficam de fora.
  quoruns(avaliacaoIds: string[]): Promise<Map<string, QuorumData>>;
  // Respostas e colaboradores de cada setor por GHE, para o detalhe da participação.
  setores(avaliacaoId: string): Promise<QuorumPorSetor>;
  participantes(avaliacaoId: string): Promise<ParticipanteListItem[]>;
}

export const copsoq: FonteCopsoq = {
  avaliacoes: avaliacoesParaAJornada,
  quoruns: quorunsAoVivo,
  setores: setoresDaAvaliacao,
  participantes: listarParticipantes,
};
