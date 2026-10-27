"use client";

import { cn } from "@/src/lib/utils";
import type { ClienteSolicitacao } from "@/src/types/cliente";

const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const numero = new Intl.NumberFormat("pt-BR");

function data(iso: string | null) {
  return iso ? dia.format(new Date(iso)) : null;
}

function Detalhes({ solicitacao }: { solicitacao: ClienteSolicitacao }) {
  const partes = [
    `Enviada em ${data(solicitacao.enviadaEm)}`,
    solicitacao.inicioSugerido ? `início sugerido ${data(solicitacao.inicioSugerido)}` : null,
    solicitacao.disparoSugerido
      ? `questionário sugerido ${data(solicitacao.disparoSugerido)} às ${hora.format(new Date(solicitacao.disparoSugerido))}`
      : null,
    solicitacao.participantes !== null
      ? `${numero.format(solicitacao.participantes)} ${solicitacao.participantes === 1 ? "colaborador" : "colaboradores"}`
      : null,
  ].filter(Boolean);
  return <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">{partes.join(" · ")}</span>;
}

// O que o cliente pediu e ainda não virou demanda: aguardando a confirmação da BR MED, ou recusado
// com o motivo. Aprovada, a solicitação some daqui e a unidade entra na jornada.
export function ClienteSolicitacoes({ solicitacoes }: { solicitacoes: ClienteSolicitacao[] }) {
  if (solicitacoes.length === 0) return null;
  const aguardando = solicitacoes.filter((item) => item.status === "aguardando_brmed").length;

  return (
    <section className="rounded-2xl border border-border bg-card shadow-sm" aria-labelledby="solicitacoes-titulo">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-5 sm:px-6">
        <h2 id="solicitacoes-titulo" className="font-display text-lg font-semibold">
          Solicitações enviadas
        </h2>
        {aguardando > 0 ? (
          <span className="text-[0.8125rem] text-muted-foreground">
            {aguardando} aguardando confirmação da BR MED
          </span>
        ) : null}
      </header>

      <ul className="grid gap-x-10 px-5 pb-3 sm:px-6 lg:grid-cols-2">
        {solicitacoes.map((solicitacao) => {
          const recusada = solicitacao.status === "recusada";
          return (
            <li key={solicitacao.id} className="flex items-start gap-4 border-b border-border py-4">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[0.9375rem] font-semibold">{solicitacao.unidade}</span>
                <Detalhes solicitacao={solicitacao} />
                {recusada && solicitacao.motivoRecusa ? (
                  <span className="mt-1.5 block text-[0.8125rem] text-foreground">Motivo: {solicitacao.motivoRecusa}</span>
                ) : null}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 font-display text-xs font-semibold",
                  recusada ? "bg-destructive/10 text-destructive" : "bg-[#00AFAA]/10 text-[#00807C]",
                )}
              >
                {recusada ? "Recusada" : "Aguardando BR MED"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
