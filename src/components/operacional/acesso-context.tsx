"use client";

import { createContext, useContext, type ReactNode } from "react";

import { podeNo, type Acesso, type Permissao } from "@/src/types/acesso";

// O que a pessoa logada pode fazer: o operacional esconde as ações sem permissão. Quem decide de
// verdade é a Jornada (403); aqui é só para não oferecer o que vai ser recusado.
const AcessoContext = createContext<Acesso | null>(null);

export function AcessoProvider({ acesso, children }: { acesso: Acesso; children: ReactNode }) {
  return <AcessoContext.Provider value={acesso}>{children}</AcessoContext.Provider>;
}

// Sem provider (telas fora do operacional) não esconde nada: a Jornada continua conferindo.
export function usePode(): (permissao: Permissao) => boolean {
  const acesso = useContext(AcessoContext);
  return (permissao) => (acesso ? podeNo(acesso, permissao) : true);
}

export function useAcesso(): Acesso | null {
  return useContext(AcessoContext);
}
