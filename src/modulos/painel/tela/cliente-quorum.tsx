"use client";

import { Check, Info } from "lucide-react";

import { useContagem, useEntrada } from "@/src/modulos/painel/tela/cliente-motion";
import { plural } from "@/src/modulos/painel/tela/cliente-status";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteQuorum } from "@/src/modulos/painel/tipos";

export function ParticipacaoRing({ percentual, atingido }: { percentual: number; atingido: boolean }) {
  const entrou = useEntrada();
  const exibido = useContagem(percentual, 1800);
  const raio = 52;
  const circunferencia = 2 * Math.PI * raio;
  const preenchido = (Math.min(100, Math.max(0, percentual)) / 100) * circunferencia;
  return (
    <div className="relative h-24 w-24 shrink-0 self-center sm:h-[8.75rem] sm:w-[8.75rem] md:self-auto">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={raio} fill="none" strokeWidth="10" className="stroke-[#eceff1]" />
        <circle
          cx="60"
          cy="60"
          r={raio}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${entrou ? preenchido : 0} ${circunferencia}`}
          className={cn(
            "transition-[stroke-dasharray] duration-[1800ms] ease-out motion-reduce:transition-none",
            "stroke-primary",
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-2xl font-bold leading-none tabular-nums text-primary sm:text-[1.875rem]">
          {exibido}%
        </span>
        <span className="mt-1 text-[0.625rem] leading-tight text-muted-foreground sm:text-[0.6875rem]">
          do quórum de
          <br />
          participação
        </span>
      </div>
    </div>
  );
}

// Texto de apoio num ícone: aparece no hover e no foco do teclado.
export function Dica({ texto, rotulo }: { texto: React.ReactNode; rotulo?: string }) {
  return (
    <span className="group relative inline-flex cursor-help text-muted-foreground/70" tabIndex={0} aria-label={rotulo ?? (typeof texto === "string" ? texto : undefined)}>
      <Info className="h-3.5 w-3.5" aria-hidden="true" />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-[calc(100%+0.5rem)] left-1/2 z-10 w-60 -translate-x-1/2 rounded-lg bg-foreground px-3 py-2 text-xs font-normal normal-case leading-snug tracking-normal text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100"
      >
        {texto}
      </span>
    </span>
  );
}

export function QuorumExplicacao({ quorum, coletaAberta }: { quorum: ClienteQuorum; coletaAberta: boolean }) {
  const faltam = Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas);
  const pendentes = quorum.ghes.filter((ghe) => !ghe.atingido).length;
  const destaque = quorum.atingido || !coletaAberta;
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-md px-3 py-2.5 text-xs leading-relaxed",
        destaque ? "bg-primary/10 text-primary" : "bg-secondary/15 text-foreground",
      )}
    >
      {destaque ? (
        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={3} />
      ) : (
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
      )}
      <p>
        {quorum.atingido ? (
          "Todos os grupos atingiram o quórum de participação. A pesquisa teve respostas suficientes para a análise."
        ) : !coletaAberta ? (
          <>
            <strong className="font-semibold">Coleta finalizada.</strong>{" "}
            <span className="text-muted-foreground">
              A pesquisa recebeu {plural(quorum.totalRespostas, "resposta", "respostas")} de{" "}
              {plural(quorum.totalColaboradores, "colaborador convidado", "colaboradores convidados")} e seguiu às
              próximas etapas.
            </span>
          </>
        ) : (
          <>
            <strong className="font-semibold">
              Faltam {plural(faltam, "resposta", "respostas")} em {plural(pendentes, "grupo", "grupos")}.
            </strong>{" "}
            <span className="text-muted-foreground">
              Cada grupo de exposição (GHE) tem um mínimo próprio, e respostas a mais em um grupo não compensam a falta
              em outro.
            </span>
          </>
        )}
      </p>
    </div>
  );
}
