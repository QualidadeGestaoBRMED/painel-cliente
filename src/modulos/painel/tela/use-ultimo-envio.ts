"use client";

import { useEffect, useMemo, useState } from "react";

import type { ClienteUnidade } from "@/src/modulos/painel/tipos";

type Envio = { ultimoEnvioEm: string | null; reenvios: number | null };

// Ao abrir a unidade, busca o último envio do questionário aos colaboradores e quantos reenvios houve
// (`/api/reenvio-ultimo`, leitura do COPSOQ) para a linha do tempo. O quórum já chega ao vivo do
// COPSOQ com o painel.
export function useUnidadeComUltimoEnvio(unidade: ClienteUnidade | null): ClienteUnidade | null {
  const [envio, setEnvio] = useState<Envio | null>(null);

  useEffect(() => {
    setEnvio(null);
    // A pesquisa da jornada: a que está em coleta, senão a primeira já disparada.
    const daJornada = unidade?.pesquisaEmColeta?.id ?? unidade?.servicos.find((servico) => servico.pesquisa?.quorum)?.pesquisa?.id;
    if (!daJornada) return;
    const controle = new AbortController();
    fetch(`/api/reenvio-ultimo?cardId=${encodeURIComponent(daJornada)}`, { signal: controle.signal, cache: "no-store" })
      .then((resposta) => (resposta.ok ? (resposta.json() as Promise<Partial<Envio>>) : null))
      .then((corpo) => corpo && setEnvio({ ultimoEnvioEm: corpo.ultimoEnvioEm ?? null, reenvios: corpo.reenvios ?? null }))
      // Sem o COPSOQ, a linha do tempo fica sem os reenvios.
      .catch(() => undefined);
    return () => controle.abort();
  }, [unidade]);

  return useMemo(
    () => (unidade && envio ? { ...unidade, jornada: { ...unidade.jornada, ...envio } } : unidade),
    [unidade, envio],
  );
}
