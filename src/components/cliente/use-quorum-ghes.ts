"use client";

import { useEffect, useMemo, useState } from "react";

import type { ClientePesquisa, ClienteQuorum, ClienteUnidade } from "@/src/types/cliente";

// A home traz uma cópia do quórum de cada pesquisa, sem os GHEs. Ao abrir a unidade, o quórum vem
// do COPSOQ (`/api/quorum`) e substitui essa cópia: o rastreio, o anel e os GHEs mostram o mesmo número.
// Vem também o último envio do questionário aos colaboradores (`/api/reenvio-ultimo`), para a linha
// do tempo. As duas consultas só leem o COPSOQ.
export function useUnidadeComGhes(unidade: ClienteUnidade | null): ClienteUnidade | null {
  const [aoVivo, setAoVivo] = useState<Record<string, ClienteQuorum>>({});
  const [ultimoEnvioEm, setUltimoEnvioEm] = useState<string | null>(null);

  useEffect(() => {
    setAoVivo({});
    setUltimoEnvioEm(null);
    if (!unidade) return;
    const pesquisas = [unidade.pesquisaEmColeta, ...unidade.servicos.map((servico) => servico.pesquisa)];
    const ids = [...new Set(pesquisas.flatMap((pesquisa) => (pesquisa?.quorum ? [pesquisa.id] : [])))];
    const controle = new AbortController();
    const ler = <T,>(url: string, usar: (corpo: T) => void) =>
      fetch(url, { signal: controle.signal, cache: "no-store" })
        .then((resposta) => (resposta.ok ? (resposta.json() as Promise<T>) : null))
        .then((corpo) => corpo && usar(corpo))
        // Sem o COPSOQ fica o que a home trouxe.
        .catch(() => undefined);
    for (const id of ids) {
      ler<ClienteQuorum>(`/api/quorum?cardId=${encodeURIComponent(id)}`, (quorum) => {
        if (Array.isArray(quorum.ghes)) setAoVivo((atual) => ({ ...atual, [id]: quorum }));
      });
    }
    // A pesquisa da jornada: a que está em coleta, senão a primeira já disparada.
    const daJornada = unidade.pesquisaEmColeta?.id ?? ids[0];
    if (daJornada) {
      ler<{ ultimoEnvioEm: string | null }>(`/api/reenvio-ultimo?cardId=${encodeURIComponent(daJornada)}`, (corpo) =>
        setUltimoEnvioEm(corpo.ultimoEnvioEm ?? null),
      );
    }
    return () => controle.abort();
  }, [unidade]);

  return useMemo(() => {
    if (!unidade || (Object.keys(aoVivo).length === 0 && !ultimoEnvioEm)) return unidade;
    // A pesquisa aparece em dois lugares: em cada serviço e em `pesquisaEmColeta` (lida pelo rastreio).
    const comQuorum = <T extends ClientePesquisa | null>(pesquisa: T): T =>
      pesquisa && aoVivo[pesquisa.id] ? { ...pesquisa, quorum: aoVivo[pesquisa.id] } : pesquisa;
    const marcos = unidade.jornada.marcos ?? {
      visitaDatasEnviadasEm: null,
      visitaEscolhidaEm: null,
      apresentacaoDatasEnviadasEm: null,
      apresentacaoEscolhidaEm: null,
    };
    return {
      ...unidade,
      jornada: ultimoEnvioEm ? { ...unidade.jornada, marcos: { ...marcos, ultimoEnvioEm } } : unidade.jornada,
      pesquisaEmColeta: comQuorum(unidade.pesquisaEmColeta),
      servicos: unidade.servicos.map((servico) =>
        servico.pesquisa ? { ...servico, pesquisa: comQuorum(servico.pesquisa) } : servico,
      ),
    };
  }, [unidade, aoVivo, ultimoEnvioEm]);
}
