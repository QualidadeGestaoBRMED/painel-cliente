"use client";

import { Check } from "lucide-react";

import { useEntrada } from "@/src/modulos/painel/tela/cliente-motion";
import { etapaDataLabel } from "@/src/modulos/painel/tela/cliente-status";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteEtapa } from "@/src/modulos/painel/tipos";

function Marcador({ status }: { status: ClienteEtapa["status"] }) {
  if (status === "concluida") {
    return (
      <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (status === "atual") {
    return (
      <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card">
        <span className="h-2.5 w-2.5 rounded-full bg-secondary" />
      </span>
    );
  }
  return <span className="relative z-10 h-6 w-6 shrink-0 rounded-full border-2 border-border bg-card" />;
}

// Etapas da pesquisa na horizontal (vertical no celular). Só a próxima etapa
// ganha rótulo: "A iniciar" embaixo de "Encerramento" lia como contradição.
export function PesquisaStepper({ etapas }: { etapas: ClienteEtapa[] }) {
  const entrou = useEntrada();
  const proxima = etapas.findIndex((etapa) => etapa.status === "pendente");
  return (
    <ol className="flex flex-col gap-4 sm:flex-row sm:gap-0">
      {etapas.map((etapa, index) => {
        const ultima = index === etapas.length - 1;
        return (
          <li key={etapa.id} className="relative flex gap-3 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:text-center">
            {!ultima ? (
              <span className="absolute left-[0.6875rem] top-6 h-[calc(100%-0.5rem)] w-0.5 bg-border sm:left-1/2 sm:top-[0.6875rem] sm:h-0.5 sm:w-full">
                {etapa.status === "concluida" ? (
                  <span
                    className="absolute inset-0 origin-top bg-primary transition-transform duration-[800ms] ease-out motion-reduce:transition-none sm:origin-left"
                    style={{ transform: entrou ? "scale(1)" : "scale(0)", transitionDelay: `${index * 300}ms` }}
                  />
                ) : null}
              </span>
            ) : null}
            <Marcador status={etapa.status} />
            <div className="min-w-0 sm:px-2">
              <p
                className={cn(
                  "text-sm font-medium leading-tight",
                  etapa.status === "pendente" && "text-muted-foreground",
                  etapa.status === "atual" && "font-semibold text-primary",
                )}
              >
                {etapa.label}
              </p>
              <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">
                {etapa.status !== "pendente" ? etapaDataLabel(etapa) : index === proxima ? "Próxima etapa" : " "}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
