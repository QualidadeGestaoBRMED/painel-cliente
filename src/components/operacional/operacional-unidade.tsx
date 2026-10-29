"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { CalendarPlus, Check, ExternalLink, Loader2, Plus, X } from "lucide-react";

import { dataHora } from "@/src/components/operacional/formato";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade, ClienteVisita, ClienteVisitaStatus } from "@/src/types/cliente";

const STATUS: Record<ClienteVisitaStatus, { label: string; cor: string }> = {
  a_agendar: { label: "A agendar", cor: "bg-[#9BD5E1] text-[#193B4F]" },
  aguardando_cliente: { label: "Cliente escolhendo", cor: "bg-[#00AFAA] text-white" },
  marcada: { label: "Marcada", cor: "bg-card text-[#007891] shadow-[inset_0_0_0_1.5px_#7EBFCC]" },
  realizada: { label: "Realizada", cor: "bg-[#007891] text-white" },
};

const CAMPO =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

async function enviar(url: string, corpo?: unknown): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: corpo ? { "Content-Type": "application/json" } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (response.ok) return null;
    const dados = await response.json().catch(() => ({}));
    return dados?.error ?? dados?.detail ?? `Falha (${response.status}).`;
  } catch {
    return "A Jornada não respondeu.";
  }
}

// Datas que a ST sugere; o cliente escolhe uma na home dele.
function SugerirDatas({ base, onFeito, onCancelar }: { base: string; onFeito: () => void; onCancelar: () => void }) {
  const [datas, setDatas] = useState([""]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const preenchidas = datas.filter(Boolean);

  const confirmar = async (event: React.FormEvent) => {
    event.preventDefault();
    setEnviando(true);
    setErro(null);
    const falha = await enviar(`${base}/datas`, { datas: preenchidas });
    setEnviando(false);
    if (falha) setErro(falha);
    else onFeito();
  };

  return (
    <form onSubmit={confirmar} className="mt-3 space-y-2 rounded-lg bg-muted/50 p-3">
      <p className="text-xs text-muted-foreground">Horário de Brasília. O cliente escolhe uma das datas.</p>
      {datas.map((valor, index) => (
        <input
          key={index}
          type="datetime-local"
          aria-label={`Data ${index + 1}`}
          value={valor}
          onChange={(event) => setDatas((atual) => atual.map((item, i) => (i === index ? event.target.value : item)))}
          className={CAMPO}
        />
      ))}
      {datas.length < 3 ? (
        <button type="button" onClick={() => setDatas((atual) => [...atual, ""])} className="text-xs font-medium text-primary hover:underline">
          + outra data
        </button>
      ) : null}
      {erro ? <p className="text-xs text-destructive">{erro}</p> : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={enviando || preenchidas.length === 0}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Enviar ao cliente
        </Button>
      </div>
    </form>
  );
}

function LinhaVisita({ visita, base, onAlterada }: { visita: ClienteVisita; base: string; onAlterada: () => void }) {
  const [sugerindo, setSugerindo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const meta = STATUS[visita.status];
  const aberta = visita.status !== "realizada";

  const realizada = async () => {
    setEnviando(true);
    setErro(null);
    const falha = await enviar(`${base}/realizada`);
    setEnviando(false);
    if (falha) setErro(falha);
    else onAlterada();
  };

  return (
    <li className="py-3.5">
      <div className="flex items-center gap-3">
        <span className="font-display text-[0.9375rem] font-semibold">Visita {visita.numero}</span>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", meta.cor)}>{meta.label}</span>
      </div>
      {visita.data ? <p className="mt-1 text-sm text-muted-foreground">{dataHora(visita.data)}</p> : null}
      {visita.status === "aguardando_cliente" ? (
        <p className="mt-1 text-sm text-muted-foreground">Sugeridas: {visita.opcoes.map(dataHora).join(" · ")}</p>
      ) : null}

      {aberta && !sugerindo ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {visita.status === "marcada" ? (
            <Button size="sm" onClick={realizada} disabled={enviando}>
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Marcar como realizada
            </Button>
          ) : null}
          <Button size="sm" variant={visita.status === "a_agendar" ? "default" : "outline"} onClick={() => setSugerindo(true)}>
            <CalendarPlus className="h-4 w-4" />
            {visita.status === "a_agendar" ? "Sugerir datas" : visita.status === "marcada" ? "Remarcar" : "Trocar datas"}
          </Button>
        </div>
      ) : null}
      {sugerindo ? (
        <SugerirDatas
          base={base}
          onCancelar={() => setSugerindo(false)}
          onFeito={() => {
            setSugerindo(false);
            onAlterada();
          }}
        />
      ) : null}
      {erro ? <p className="mt-2 text-xs text-destructive">{erro}</p> : null}
    </li>
  );
}

// Painel da unidade para a ST: as visitas da demanda e o que dá para fazer com elas. A segurança
// pode pedir outra visita a qualquer momento (depois do questionário, antes da apresentação...).
export function OperacionalUnidade({
  unidade,
  grupo,
  grupoId,
  onClose,
  onAlterada,
}: {
  unidade: ClienteUnidade | null;
  grupo: string;
  grupoId: string;
  onClose: () => void;
  onAlterada: () => void;
}) {
  const [adicionando, setAdicionando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => setErro(null), [unidade?.id]);

  useEffect(() => {
    if (!unidade) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unidade, onClose]);

  if (!unidade) return null;
  const visitas = unidade.jornada.visitas ?? [];
  const emAberto = visitas.some((visita) => visita.status !== "realizada");
  const base = `/api/operacional/demandas/${unidade.id}/visitas`;

  const adicionar = async () => {
    setAdicionando(true);
    setErro(null);
    const falha = await enviar(base);
    setAdicionando(false);
    if (falha) setErro(falha);
    else onAlterada();
  };

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in justify-end bg-foreground/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="unidade-titulo"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-card shadow-xl"
      >
        <header className="flex items-start gap-3 border-b border-border px-6 pb-4 pt-5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-muted-foreground">{grupo}</p>
            <h2 id="unidade-titulo" className="truncate font-display text-xl font-semibold">
              {unidade.nome}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{unidade.jornada.acao}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>

        <section className="flex-1 overflow-y-auto px-6 py-4" aria-labelledby="visitas-titulo">
          <h3 id="visitas-titulo" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Visitas técnicas
          </h3>
          {visitas.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">Esta demanda não tem visita.</p>
          ) : (
            <ul className="divide-y divide-border">
              {visitas.map((visita) => (
                <LinhaVisita key={visita.numero} visita={visita} base={base} onAlterada={onAlterada} />
              ))}
            </ul>
          )}

          <div className="mt-2 border-t border-border pt-4">
            <Button variant="outline" size="sm" onClick={adicionar} disabled={emAberto || adicionando}>
              {adicionando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Adicionar visita
            </Button>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {emAberto ? "Conclua a visita em aberto antes de adicionar outra." : "Quando a segurança pedir mais uma visita."}
            </p>
            {erro ? <p className="mt-2 text-xs text-destructive">{erro}</p> : null}
          </div>
        </section>

        <footer className="border-t border-border px-6 py-3.5">
          <Link href={`/?grupo=${encodeURIComponent(grupoId)}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            Ver como cliente
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </aside>
    </div>
  );
}
