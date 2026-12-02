"use client";

import { useEffect, useMemo, useState } from "react";

import type { ClienteUnidade } from "@/src/modulos/painel/tipos";

// Ao abrir a unidade, busca o último envio do questionário aos colaboradores (`/api/reenvio-ultimo`,
// leitura do COPSOQ) para a linha do tempo. O quórum já chega ao vivo do COPSOQ com o painel.
export function useUnidadeComUltimoEnvio(unidade: ClienteUnidade | null): ClienteUnidade | null {
  const [ultimoEnvioEm, setUltimoEnvioEm] = useState<string | null>(null);

  useEffect(() => {
    setUltimoEnvioEm(null);
    // A pesquisa da jornada: a que está em coleta, senão a primeira já disparada.
    const daJornada = unidade?.pesquisaEmColeta?.id ?? unidade?.servicos.find((servico) => servico.pesquisa?.quorum)?.pesquisa?.id;
    if (!daJornada) return;
    const controle = new AbortController();
    fetch(`/api/reenvio-ultimo?cardId=${encodeURIComponent(daJornada)}`, { signal: controle.signal, cache: "no-store" })
      .then((resposta) => (resposta.ok ? (resposta.json() as Promise<{ ultimoEnvioEm: string | null }>) : null))
      .then((corpo) => corpo && setUltimoEnvioEm(corpo.ultimoEnvioEm ?? null))
      // Sem o COPSOQ, a linha do tempo fica sem o último envio.
      .catch(() => undefined);
    return () => controle.abort();
  }, [unidade]);

  return useMemo(
    () => (unidade && ultimoEnvioEm ? { ...unidade, jornada: { ...unidade.jornada, ultimoEnvioEm } } : unidade),
    [unidade, ultimoEnvioEm],
  );
}
