"use client";

import { Lock } from "lucide-react";

import { etapasDaJornadaNarradas, periodoDaEtapa, tempoPorResponsavel } from "@/src/modulos/painel/dominio/jornada-narrada";
import { useEntrada } from "@/src/modulos/painel/tela/cliente-motion";
import { LinhaDoTempo, type Barra } from "@/src/modulos/painel/tela/cliente-pesquisa-evolucao";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteJornada, ClienteQuorum, ClienteResponsavel } from "@/src/modulos/painel/tipos";

// As cores de "Onde está sua AEP" no painel: com você em âmbar, com a BR MED em azul petróleo.
export const COR_RESPONSAVEL: Record<ClienteResponsavel, string> = { brmed: "#007891", cliente: "#CC851E" };
const QUEM: Record<ClienteResponsavel, string> = { brmed: "BR MED", cliente: "Você" };

// Lista das etapas da AEP para o informativo, impressa de cima para baixo. A etapa de agora vem
// destacada; a elaboração aparece travada enquanto visita ou questionário não terminam.
export function OndeEstaSuaAep({ jornada, quorum }: { jornada: ClienteJornada; quorum: ClienteQuorum | null }) {
  const entrou = useEntrada();
  const etapas = etapasDaJornadaNarradas(jornada, quorum);
  return (
    <div className="mt-10">
      {etapas.map((etapa, index) => {
        const cor = COR_RESPONSAVEL[etapa.responsavel];
        return (
          <div
            key={etapa.id}
            className="grid grid-cols-[22px_minmax(0,1fr)] items-baseline gap-x-5 gap-y-1 border-t border-border py-4 last:border-b sm:grid-cols-[26px_220px_minmax(0,1fr)_auto]"
          >
            <span
              className={cn(
                "relative top-px flex h-2.5 w-2.5 items-center justify-center rounded-full border-[1.5px] transition-transform duration-500 motion-reduce:transition-none",
                entrou ? "scale-100" : "scale-0",
              )}
              style={{
                transitionDelay: `${index * 160}ms`,
                borderColor: etapa.status === "pendente" ? "#BFC3C6" : cor,
                background: etapa.status === "concluida" ? cor : "#fff",
                boxShadow: etapa.status === "atual" ? `inset 0 0 0 2px #fff, inset 0 0 0 6px ${cor}` : undefined,
              }}
            />
            <b
              className={cn("flex items-center gap-1.5 font-display text-[0.90625rem] font-medium", etapa.status === "pendente" && "text-muted-foreground")}
              style={etapa.status === "atual" ? { color: cor } : undefined}
            >
              {etapa.bloqueada ? <Lock className="h-3.5 w-3.5" aria-label="Aguarda as etapas anteriores" /> : null}
              {etapa.titulo}
            </b>
            <small className="col-start-2 text-[0.8125rem] text-muted-foreground sm:col-start-auto">
              {etapa.descricao}
              {etapa.status === "atual" ? <span className="font-medium" style={{ color: cor }}> Etapa atual.</span> : null}
            </small>
            <span
              className="col-start-2 justify-self-start rounded-full px-2 py-0.5 text-[0.6875rem] font-medium sm:col-start-auto sm:justify-self-end"
              style={{ color: cor, background: `${cor}1A` }}
            >
              {QUEM[etapa.responsavel]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Barras da linha do tempo a partir da jornada: períodos para questionário e elaboração, marcos para
// a solicitação, a visita realizada e a entrega. Só entra o que já aconteceu ou está em curso.
export function barrasDaJornada(jornada: ClienteJornada, agora = Date.now()): Barra[] {
  const barras: Barra[] = [];
  const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);
  for (const etapa of etapasDaJornadaNarradas(jornada, null)) {
    const cor = COR_RESPONSAVEL[etapa.responsavel];
    const base = { id: etapa.id, label: etapa.titulo, status: etapa.status, cor };
    if (etapa.id === "visita") {
      const quando = ms(jornada.visitaEm);
      if (etapa.status === "concluida" && !Number.isNaN(quando)) barras.push({ ...base, inicio: quando, fim: quando, marco: true });
      continue;
    }
    if (etapa.id === "solicitacao" || etapa.id === "entrega") {
      const quando = ms(etapa.inicio);
      if (etapa.status === "concluida" && !Number.isNaN(quando)) barras.push({ ...base, inicio: quando, fim: quando, marco: true });
      continue;
    }
    const periodo = periodoDaEtapa(etapa, jornada, agora);
    if (!periodo) continue;
    // Sem fim conhecido, só o início é certo: vira marco em vez de barra até hoje.
    barras.push({ ...base, inicio: periodo.inicio, fim: periodo.fim ?? periodo.inicio, marco: periodo.fim === null });
  }
  return barras;
}

export function LinhaDoTempoDaJornada({ jornada, agora = Date.now() }: { jornada: ClienteJornada; agora?: number }) {
  const tempo = tempoPorResponsavel(jornada, agora);
  return (
    <div className="mt-8 space-y-5">
      <LinhaDoTempo
        barras={barrasDaJornada(jornada, agora)}
        concluida={jornada.situacao === "concluida"}
        agora={agora}
        legenda={[
          { nome: "Com você", cor: COR_RESPONSAVEL.cliente },
          { nome: "Com a BR MED", cor: COR_RESPONSAVEL.brmed },
        ]}
      />
      <p className="text-sm text-muted-foreground">
        <b className="font-display font-semibold" style={{ color: COR_RESPONSAVEL.cliente }}>
          {tempo.cliente} {tempo.cliente === 1 ? "dia" : "dias"}
        </b>{" "}
        em etapas com você ·{" "}
        <b className="font-display font-semibold" style={{ color: COR_RESPONSAVEL.brmed }}>
          {tempo.brmed} {tempo.brmed === 1 ? "dia" : "dias"}
        </b>{" "}
        em etapas com a BR MED
      </p>
    </div>
  );
}
