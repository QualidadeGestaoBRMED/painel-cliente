import "server-only";

import { empresasDosCards } from "@/src/fontes/pipefy/empresas";
import { paisDoSnapshot, snapshotAtualizadoEm, snapshotDosPais, type SnapshotDoGrupo } from "@/src/fontes/pipefy/snapshot";
import type { EmpresaBrNet } from "@/src/fontes/pipefy/tipos";

export type { SnapshotDoGrupo } from "@/src/fontes/pipefy/snapshot";

// O que o painel precisa do Pipefy. As fases, os campos e as pesquisas vêm do snapshot que o
// painel-copsoq grava (snapshot.ts); a empresa do BR NET de cada card vem da API do Pipefy, com cache no
// banco (empresas.ts). Outra fonte (a Jornada, por exemplo) entra implementando esta interface.
export interface FontePipefy {
  // Quando o snapshot foi atualizado pela última vez.
  atualizadoEm(): Promise<string | null>;
  // Cards pai do snapshot, com a etiqueta de cada linha deles.
  pais(): Promise<Array<{ pai: string; etiqueta: string | null }>>;
  // Empresa do BR NET de cada card (null: campo "[New] Informar a empresa (BR NET)" vazio).
  empresas(cardIds: string[]): Promise<Map<string, EmpresaBrNet | null>>;
  // Linhas (cards filhos), pesquisas ligadas e os cards pai e filho, com os campos pedidos.
  dosPais(pais: string[], campos: string[]): Promise<SnapshotDoGrupo>;
}

export const pipefy: FontePipefy = {
  atualizadoEm: snapshotAtualizadoEm,
  pais: paisDoSnapshot,
  empresas: (cardIds) => empresasDosCards(cardIds),
  dosPais: snapshotDosPais,
};
