import "server-only";

import {
  gruposDasPesquisas,
  gruposDoSnapshot,
  snapshotAtualizadoEm,
  snapshotDoGrupo,
  type SnapshotDoGrupo,
} from "@/src/fontes/pipefy/snapshot";

export type { SnapshotDoGrupo } from "@/src/fontes/pipefy/snapshot";

// O que o painel precisa do Pipefy. Hoje quem responde é o snapshot do painel-copsoq no Neon
// (snapshot.ts); outra fonte (a Jornada, por exemplo) entra implementando esta interface.
export interface FontePipefy {
  // Quando a fonte foi atualizada pela última vez.
  atualizadoEm(): Promise<string | null>;
  // Linhas (cards filhos), pesquisas ligadas e os cards pai e filho do grupo, com os campos pedidos.
  grupo(nome: string, campos: string[]): Promise<SnapshotDoGrupo>;
  // Grupos com a etiqueta de cada linha.
  grupos(): Promise<Array<{ grupo: string; etiqueta: string | null }>>;
  // Grupo de cada pesquisa, pelos ids das avaliações.
  gruposDasPesquisas(ids: string[]): Promise<string[]>;
}

export const pipefy: FontePipefy = {
  atualizadoEm: snapshotAtualizadoEm,
  grupo: snapshotDoGrupo,
  grupos: gruposDoSnapshot,
  gruposDasPesquisas,
};
