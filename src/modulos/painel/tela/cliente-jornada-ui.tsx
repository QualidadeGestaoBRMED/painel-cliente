"use client";

import { cn } from "@/src/compartilhado/utils";
import type { ClienteJornada, ClienteResponsavel } from "@/src/modulos/painel/tipos";

const DIA = 86_400_000;

// Etiqueta "com quem está". Uma atividade do cliente em aberto toma o lugar dela.
export function EtiquetaResponsavel({ jornada, className }: { jornada: ClienteJornada; className?: string }) {
  const { situacao, atividade } = jornada;
  const [texto, tom] =
    atividade
      ? [atividade.etiqueta, "bg-aviso/15 text-critico"]
      : situacao === "com_brmed"
        ? ["Com a BR MED", "bg-primary/10 text-primary"]
        : situacao === "concluida"
          ? ["AEP entregue", "bg-[#E4F3EA] text-[#1E7A4A]"]
          : ["Não iniciada", "bg-muted text-muted-foreground"];
  return (
    <span className={cn("inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium", tom, className)}>
      {texto}
    </span>
  );
}

export function diasDesde(iso: string | null, agora = Date.now()) {
  if (!iso) return null;
  const inicio = new Date(iso).getTime();
  return Number.isNaN(inicio) ? null : Math.max(0, Math.round((agora - inicio) / DIA));
}

export type Segmento = { inicio: number; fim: number; responsavel: ClienteResponsavel };

// Segmentos da barra de uma avaliação: cada etapa que já começou, até o fim dela ou até hoje.
export function segmentosDaJornada(jornada: ClienteJornada, agora: number): Segmento[] {
  return jornada.etapas
    .filter((etapa) => etapa.inicio && etapa.status !== "pendente")
    .map((etapa) => ({
      inicio: new Date(etapa.inicio as string).getTime(),
      fim: etapa.fim ? new Date(etapa.fim).getTime() : agora,
      responsavel: etapa.responsavel,
    }))
    .filter((segmento) => !Number.isNaN(segmento.inicio) && segmento.fim >= segmento.inicio);
}
