"use client";

import { useEffect, useRef, useState } from "react";

import { Inbox } from "lucide-react";

import { cn } from "@/src/lib/utils";
import type { ClienteSolicitacao } from "@/src/types/cliente";

const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

// O que o cliente pediu e ainda não virou demanda: aguardando a BR MED, ou recusado com o motivo.
// Fica num botão ao lado de "Solicitar avaliação" para não ocupar a home.
export function ClienteSolicitacoes({ solicitacoes }: { solicitacoes: ClienteSolicitacao[] }) {
  const [aberta, setAberta] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberta) return;
    const fora = (event: MouseEvent) => {
      if (!raiz.current?.contains(event.target as Node)) setAberta(false);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setAberta(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberta]);

  if (solicitacoes.length === 0) return null;
  const temRecusa = solicitacoes.some((item) => item.status === "recusada");

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => setAberta((atual) => !atual)}
        aria-expanded={aberta}
        className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Inbox className="h-4 w-4" />
        Solicitações
        <span
          className={cn(
            "rounded-full px-1.5 text-xs tabular-nums",
            temRecusa ? "bg-destructive/10 text-destructive" : "bg-[#00AFAA]/10 text-[#00807C]",
          )}
        >
          {solicitacoes.length}
        </span>
      </button>

      {aberta ? (
        <ul className="absolute right-0 z-40 mt-2 max-h-96 w-80 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-lg">
          {solicitacoes.map((solicitacao) => {
            const recusada = solicitacao.status === "recusada";
            return (
              <li key={solicitacao.id} className="rounded-lg px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold" title={solicitacao.unidade}>
                    {solicitacao.unidade}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      recusada ? "bg-destructive/10 text-destructive" : "bg-[#00AFAA]/10 text-[#00807C]",
                    )}
                  >
                    {recusada ? "Recusada" : "Aguardando"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">Enviada em {dia.format(new Date(solicitacao.enviadaEm))}</p>
                {recusada && solicitacao.motivoRecusa ? (
                  <p className="mt-1 line-clamp-2 text-xs" title={solicitacao.motivoRecusa}>
                    {solicitacao.motivoRecusa}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
