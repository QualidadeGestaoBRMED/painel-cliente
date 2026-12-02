"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AlertTriangle, Download, ExternalLink, FlaskConical, Loader2, OctagonAlert, RefreshCw, Search } from "lucide-react";

import { normalizeText } from "@/src/compartilhado/normalize";
import { Button } from "@/src/compartilhado/ui/button";
import { cn } from "@/src/compartilhado/utils";
import { TituloDaPagina } from "@/src/modulos/admin/tela/area";
import { LINK_DO_CARD, type Achado, type Gravidade } from "@/src/modulos/auditoria/dominio";
import type { Auditoria } from "@/src/modulos/auditoria/servidor";

const GRAVIDADES: Array<{ id: Gravidade; rotulo: string; plural: string; icone: typeof OctagonAlert; cor: string; fundo: string }> = [
  { id: "erro", rotulo: "Erro", plural: "Erros", icone: OctagonAlert, cor: "text-critico", fundo: "bg-critico/10" },
  { id: "pendencia", rotulo: "Pendência", plural: "Pendências de dados", icone: AlertTriangle, cor: "text-[#A05E1E]", fundo: "bg-aviso/15" },
  { id: "teste", rotulo: "Teste", plural: "Cards de teste", icone: FlaskConical, cor: "text-[#767A7B]", fundo: "bg-[#F3F3F3]" },
];
const META = Object.fromEntries(GRAVIDADES.map((item) => [item.id, item])) as Record<Gravidade, (typeof GRAVIDADES)[number]>;
const ORDEM: Record<Gravidade, number> = { erro: 0, pendencia: 1, teste: 2 };

const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "—";

function Selo({ gravidade }: { gravidade: Gravidade }) {
  const meta = META[gravidade];
  const Icone = meta.icone;
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium", meta.fundo, meta.cor)}>
      <Icone className="size-3.5" />
      {meta.rotulo}
    </span>
  );
}

function exportarCsv(achados: Achado[]) {
  const colunas: Array<[string, (achado: Achado) => string]> = [
    ["Gravidade", (a) => META[a.gravidade].rotulo],
    ["Código", (a) => a.codigo],
    ["Título", (a) => a.titulo],
    ["Grupo", (a) => a.grupo],
    ["Unidade", (a) => a.unidade],
    ["Detalhe", (a) => a.detalhe],
    ["Onde", (a) => a.onde],
    ["Card", (a) => (a.card ? LINK_DO_CARD(a.card) : "")],
  ];
  const celula = (valor: string) => `"${valor.replaceAll('"', '""')}"`;
  const linhas = [colunas.map(([titulo]) => celula(titulo)).join(";"), ...achados.map((a) => colunas.map(([, ler]) => celula(ler(a))).join(";"))];
  const url = URL.createObjectURL(new Blob(["﻿" + linhas.join("\n")], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `auditoria-${new Date().toISOString().slice(0, 10)}.csv` });
  link.click();
  URL.revokeObjectURL(url);
}

export function AuditoriaDosDados() {
  const [dados, setDados] = useState<Auditoria | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [gravidade, setGravidade] = useState<Gravidade | null>(null);
  const [grupo, setGrupo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [busca, setBusca] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const resposta = await fetch("/api/admin/auditoria", { cache: "no-store" });
      const corpo = (await resposta.json()) as Auditoria & { error?: string };
      if (!resposta.ok) throw new Error(corpo.error ?? `Falha (${resposta.status}).`);
      setDados(corpo);
      setErro(null);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const achados = useMemo(() => dados?.achados ?? [], [dados]);
  const codigos = useMemo(() => {
    const titulos = new Map<string, string>();
    for (const achado of achados) titulos.set(achado.codigo, achado.titulo);
    return [...titulos].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [achados]);

  const visiveis = useMemo(() => {
    const termo = normalizeText(busca);
    return achados
      .filter(
        (achado) =>
          (!gravidade || achado.gravidade === gravidade) &&
          (!grupo || achado.grupo === grupo) &&
          (!codigo || achado.codigo === codigo) &&
          (!termo || normalizeText(`${achado.unidade} ${achado.titulo} ${achado.detalhe} ${achado.card ?? ""}`).includes(termo)),
      )
      .sort((a, b) => ORDEM[a.gravidade] - ORDEM[b.gravidade] || a.grupo.localeCompare(b.grupo, "pt-BR") || a.unidade.localeCompare(b.unidade, "pt-BR"));
  }, [achados, gravidade, grupo, codigo, busca]);

  const contagem = (alvo: Gravidade) => achados.filter((achado) => achado.gravidade === alvo && (!grupo || achado.grupo === grupo)).length;

  return (
    <div className="mx-auto flex w-full max-w-[87.5rem] flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <TituloDaPagina
        titulo="Auditoria dos dados"
        descricao="O que está errado, faltando ou é teste nos grupos cadastrados, com o card onde corrigir. Usa as mesmas regras que montam o painel do cliente."
        acoes={
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-[#767A7B]">
              Snapshot de {dataHora(dados?.snapshotEm ?? null)} · conferida às {dataHora(dados?.geradaEm ?? null)}
            </span>
            <Button variant="outline" size="sm" onClick={() => void carregar()} disabled={carregando}>
              {carregando ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Atualizar
            </Button>
          </div>
        }
      />

      {erro ? <p className="rounded-md border border-critico/40 bg-critico/10 px-4 py-2 text-sm text-critico">{erro}</p> : null}

      {dados?.saude.length ? (
        <section aria-labelledby="saude-titulo" className="flex flex-col gap-2">
          <h2 id="saude-titulo" className="text-[15px] font-medium text-[#193B4F]">
            Saúde dos dados
          </h2>
          <ul className="grid gap-2 lg:grid-cols-3">
            {dados.saude.map((achado) => (
              <li key={achado.id} className="rounded-xl border border-[#DFE0E2] bg-white px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[14px] font-medium text-[#193B4F]">{achado.titulo}</p>
                  <Selo gravidade={achado.gravidade} />
                </div>
                <p className="mt-1 text-[13px] text-[#767A7B]">{achado.detalhe}</p>
                <p className="mt-1 text-[12px] text-[#9EA2A3]">{achado.onde}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        {GRAVIDADES.map((meta) => {
          const Icone = meta.icone;
          const ativa = gravidade === meta.id;
          return (
            <button
              key={meta.id}
              type="button"
              aria-pressed={ativa}
              onClick={() => setGravidade(ativa ? null : meta.id)}
              className={cn(
                "flex flex-col gap-3 rounded-xl border bg-white px-[22px] pb-5 pt-4 text-left transition-colors hover:border-[#007891]/50",
                ativa ? "border-[#007891] ring-1 ring-[#007891]" : "border-[#DFE0E2]",
              )}
            >
              <span className="flex items-center gap-2 text-[13px] text-[#767A7B]">
                <Icone className={cn("size-4", meta.cor)} />
                {meta.plural}
              </span>
              <span className="text-[36px] font-medium leading-none tracking-[-0.025em] text-[#193B4F] tabular-nums">
                {carregando && !dados ? "…" : contagem(meta.id)}
              </span>
            </button>
          );
        })}
      </div>

      {dados && dados.grupos.length > 0 ? (
        <section className="overflow-hidden rounded-xl border border-[#DFE0E2] bg-white">
          <div className="border-b border-[#DFE0E2] px-5 py-3 text-[14px] font-medium text-[#193B4F]">Por grupo</div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F7F7F7] text-left text-[12px] text-[#767A7B]">
                <tr>
                  <th className="px-5 py-2 font-medium">Grupo</th>
                  {GRAVIDADES.map((meta) => (
                    <th key={meta.id} className="px-3 py-2 text-right font-medium">
                      {meta.plural}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF]">
                {dados.grupos.map((item) => (
                  <tr
                    key={item.grupoId}
                    onClick={() => setGrupo(grupo === item.grupoNome ? "" : item.grupoNome)}
                    className={cn("cursor-pointer hover:bg-[#F7F7F7]", grupo === item.grupoNome && "bg-[#007891]/5")}
                  >
                    <td className="px-5 py-2">
                      <span className="font-medium text-[#193B4F]">{item.grupoNome}</span>
                      <span className="ml-2 text-[#9EA2A3]">{item.grupoId}</span>
                      {item.falhou ? <span className="ml-2 text-critico">não foi possível ler</span> : null}
                    </td>
                    {GRAVIDADES.map((meta) => (
                      <td key={meta.id} className="px-3 py-2 text-right tabular-nums">
                        {item.contagem[meta.id] || <span className="text-[#BFC3C6]">0</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Buscar</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9EA2A3]" />
            <input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar unidade, card ou texto"
              className="h-10 w-full rounded-md border border-[#DFE0E2] bg-white pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007891]/40"
            />
          </label>
          <select
            value={grupo}
            onChange={(evento) => setGrupo(evento.target.value)}
            aria-label="Grupo"
            className="h-10 rounded-md border border-[#DFE0E2] bg-white px-3 text-sm"
          >
            <option value="">Todos os grupos</option>
            {dados?.grupos.map((item) => (
              <option key={item.grupoId} value={item.grupoNome}>
                {item.grupoNome}
              </option>
            ))}
          </select>
          <select
            value={codigo}
            onChange={(evento) => setCodigo(evento.target.value)}
            aria-label="Tipo de achado"
            className="h-10 max-w-[18rem] rounded-md border border-[#DFE0E2] bg-white px-3 text-sm"
          >
            <option value="">Todos os tipos</option>
            {codigos.map(([id, titulo]) => (
              <option key={id} value={id}>
                {titulo}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" className="ml-auto h-10" onClick={() => exportarCsv(visiveis)} disabled={visiveis.length === 0}>
            <Download className="size-4" />
            Exportar CSV
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#DFE0E2] bg-white">
          {carregando && !dados ? (
            <p className="flex items-center gap-2 px-5 py-8 text-sm text-[#767A7B]">
              <Loader2 className="size-4 animate-spin" /> Conferindo os grupos…
            </p>
          ) : visiveis.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-[#767A7B]">
              {achados.length === 0 ? "Nenhum problema nos grupos cadastrados." : "Nada com esses filtros."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="bg-[#F7F7F7] text-left text-[12px] text-[#767A7B]">
                  <tr>
                    <th className="px-5 py-2 font-medium">Gravidade</th>
                    <th className="px-3 py-2 font-medium">O que</th>
                    <th className="px-3 py-2 font-medium">Grupo · unidade</th>
                    <th className="px-3 py-2 font-medium">Onde corrigir</th>
                    <th className="px-5 py-2 font-medium">Card</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF] align-top">
                  {visiveis.map((achado) => (
                    <tr key={`${achado.grupo}:${achado.id}`}>
                      <td className="px-5 py-3">
                        <Selo gravidade={achado.gravidade} />
                      </td>
                      <td className="max-w-[28rem] px-3 py-3">
                        <p className="font-medium text-[#193B4F]">{achado.titulo}</p>
                        <p className="mt-0.5 text-[#767A7B]">{achado.detalhe}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-[#193B4F]">{achado.unidade}</p>
                        <p className="text-[#9EA2A3]">{achado.grupo}</p>
                      </td>
                      <td className="px-3 py-3 text-[#767A7B]">{achado.onde}</td>
                      <td className="whitespace-nowrap px-5 py-3">
                        {achado.card ? (
                          <a
                            href={LINK_DO_CARD(achado.card)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#007891] hover:underline"
                          >
                            {achado.card}
                            <ExternalLink className="size-3.5" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="text-[12px] text-[#9EA2A3]">
          {visiveis.length} de {achados.length} achados. Só entram os grupos cadastrados em Grupos e acessos: é por eles que o COPSOQ é conferido.
        </p>
      </section>
    </div>
  );
}
