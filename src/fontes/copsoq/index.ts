import "server-only";

import { avaliacoesDoGrupo, avaliacoesParaAJornada, listarParticipantes, statusQuorum } from "@/src/fontes/copsoq/api";
import type { AvaliacaoCopsoq, ParticipanteListItem } from "@/src/fontes/copsoq/tipos";
import type { QuorumData } from "@/src/fontes/pipefy/tipos";

export { CopsoqApiError } from "@/src/fontes/copsoq/api";

// O que o painel precisa do COPSOQ (API v2 do questionário).
export interface FonteCopsoq {
  // Avaliações do grupo por id (status, criação, quórum atingido), com cache curto.
  avaliacoes(grupoId: string): Promise<Map<string, AvaliacaoCopsoq>>;
  // Nome do grupo e ids das avaliações dele, para ligar um grupo_id a um grupo do snapshot.
  identificacaoDoGrupo(grupoId: string): Promise<{ nome: string | null; avaliacoes: string[] }>;
  quorum(avaliacaoId: string): Promise<QuorumData>;
  participantes(avaliacaoId: string): Promise<ParticipanteListItem[]>;
}

export const copsoq: FonteCopsoq = {
  avaliacoes: avaliacoesParaAJornada,
  async identificacaoDoGrupo(grupoId) {
    const itens = await avaliacoesDoGrupo(grupoId);
    return { nome: itens[0]?.group_name ?? null, avaliacoes: itens.map((item) => String(item.avaliacao_id)) };
  },
  quorum: statusQuorum,
  participantes: listarParticipantes,
};
