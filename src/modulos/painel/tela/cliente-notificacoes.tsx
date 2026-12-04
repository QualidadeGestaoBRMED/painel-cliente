"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Bell, CheckCircle2 } from "lucide-react";

import { formatDiaMes } from "@/src/modulos/painel/dominio/jornada";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteNotificacao } from "@/src/modulos/painel/tipos";

// O sino confere de novo a cada 5 minutos: o quórum vem do COPSOQ ao vivo.
const INTERVALO_MS = 5 * 60_000;

// Sino do topo: avisa quando uma pesquisa das unidades do cliente atinge o quórum. Abrir o sino
// marca tudo como lido; clicar num aviso abre a unidade.
export function ClienteNotificacoes({
  grupoId,
  onAbrirUnidade,
}: {
  grupoId: string | null;
  onAbrirUnidade: (unidadeId: string) => void;
}) {
  const [itens, setItens] = useState<ClienteNotificacao[]>([]);
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  const carregar = useCallback(async () => {
    if (!grupoId) return setItens([]);
    try {
      const resposta = await fetch(`/api/notificacoes?grupo=${encodeURIComponent(grupoId)}`, { cache: "no-store" });
      if (resposta.ok) setItens(((await resposta.json()) as { notificacoes: ClienteNotificacao[] }).notificacoes);
    } catch {
      // Sem rede, o sino fica como estava.
    }
  }, [grupoId]);

  useEffect(() => {
    void carregar();
    const timer = window.setInterval(() => void carregar(), INTERVALO_MS);
    return () => window.clearInterval(timer);
  }, [carregar]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (event: MouseEvent) => {
      if (!caixa.current?.contains(event.target as Node)) setAberto(false);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const naoLidas = itens.filter((item) => !item.lida);

  const abrir = () => {
    setAberto((atual) => !atual);
    if (aberto || naoLidas.length === 0 || !grupoId) return;
    setItens((atual) => atual.map((item) => ({ ...item, lida: true })));
    void fetch("/api/notificacoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grupo: grupoId, ids: naoLidas.map((item) => item.id) }),
    }).catch(() => undefined);
  };

  return (
    <div ref={caixa} data-tour="sino" className="relative">
      <button
        type="button"
        onClick={abrir}
        aria-label={naoLidas.length ? `Notificações: ${naoLidas.length} novas` : "Notificações"}
        aria-expanded={aberto}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <Bell className="h-[1.125rem] w-[1.125rem]" />
        {naoLidas.length ? (
          <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#CC851E] px-1 text-[0.625rem] font-bold leading-none text-white">
            {naoLidas.length > 9 ? "9+" : naoLidas.length}
          </span>
        ) : null}
      </button>
      {aberto ? (
        <div className="absolute right-0 top-11 z-[60] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-xl">
          <p className="border-b border-border px-4 py-3 text-sm font-semibold">Notificações</p>
          {itens.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Avisaremos aqui quando uma pesquisa atingir o quórum.
            </p>
          ) : (
            <ul className="max-h-[22rem] divide-y divide-border/70 overflow-y-auto">
              {itens.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setAberto(false);
                      onAbrirUnidade(item.unidadeId);
                    }}
                    className={cn("flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50", !item.lida && "bg-primary/5")}
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">Quórum atingido</span>
                      <span className="block truncate text-xs text-muted-foreground" title={item.unidade}>
                        {item.unidade} · {formatDiaMes(item.em)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
