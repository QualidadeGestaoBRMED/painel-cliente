"use client";

import { useState } from "react";

import { diasDesde } from "@/src/components/cliente/cliente-jornada-ui";
import { Dica } from "@/src/components/cliente/cliente-quorum";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { ClienteAtividade, ClienteAtividadeTipo, ClienteUnidade } from "@/src/types/cliente";

const numero = new Intl.NumberFormat("pt-BR");

// O cliente agenda e engaja; quem responde o questionário são os participantes da equipe dele.
const GRUPOS: Array<{ tipo: ClienteAtividadeTipo; titulo: string; botao: string }> = [
  { tipo: "visita", titulo: "Agendar visita técnica", botao: "Ver datas" },
  { tipo: "questionario", titulo: "Engajar participantes", botao: "Lembrar participantes" },
  { tipo: "apresentacao", titulo: "Agendar apresentação", botao: "Ver datas" },
];

type Pendencia = { unidade: ClienteUnidade; atividade: ClienteAtividade };

function ha(desde: string | null) {
  const dias = diasDesde(desde);
  return dias === null ? null : dias === 0 ? "desde hoje" : `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

function Detalhe({ unidade, atividade }: Pendencia) {
  if (atividade.tipo === "questionario") {
    const quorum = unidade.pesquisaEmColeta?.quorum;
    if (!quorum) return <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">Coleta em andamento</span>;
    const faltam = Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas);
    return (
      <span className="mt-2 flex items-center gap-2.5">
        <span className="h-1.5 w-full max-w-[11rem] overflow-hidden rounded-full bg-[#F3F3F3]" aria-hidden="true">
          <span className="block h-full rounded-full bg-[#00AFAA]" style={{ width: `${Math.min(100, quorum.percentual)}%` }} />
        </span>
        <span className="whitespace-nowrap text-[0.8125rem] text-muted-foreground">
          {quorum.percentual}% do quórum · faltam {numero.format(faltam)} {faltam === 1 ? "resposta" : "respostas"}
        </span>
      </span>
    );
  }
  if (atividade.tipo === "visita" && unidade.jornada.quorumEm) {
    return <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">Quórum já atingido</span>;
  }
  return null;
}

// O que a BR MED aguarda do cliente, agrupado por tipo de atividade. A mesma unidade pode
// aparecer em mais de um grupo (visita e questionário correm em paralelo), e cada grupo
// junta as unidades que o cliente resolve do mesmo jeito.
export function ClientePendencias({
  unidades,
  onAgir,
}: {
  unidades: ClienteUnidade[];
  onAgir: (unidade: ClienteUnidade, tipo: ClienteAtividadeTipo) => void;
}) {
  const pendencias: Pendencia[] = unidades.flatMap((unidade) => unidade.jornada.atividades.map((atividade) => ({ unidade, atividade })));
  const grupos = GRUPOS.map((grupo) => ({
    ...grupo,
    itens: pendencias
      .filter((item) => item.atividade.tipo === grupo.tipo)
      .sort((a, b) => String(a.atividade.desde ?? "").localeCompare(String(b.atividade.desde ?? ""))),
  })).filter((grupo) => grupo.itens.length > 0);

  const [aba, setAba] = useState<ClienteAtividadeTipo | null>(null);
  const atual = grupos.find((grupo) => grupo.tipo === aba) ?? grupos[0];

  const unidadesComPendencia = new Set(pendencias.map((item) => item.unidade.id)).size;

  return (
    <section className="rounded-2xl border border-border bg-card shadow-sm" aria-labelledby="pendencias-titulo">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-5 sm:px-6">
        <h2 id="pendencias-titulo" className="flex items-center gap-1.5 font-display text-lg font-semibold">
          O que a BR MED aguarda de você
          <Dica texto="Essas pendências impedem o avanço da sua demanda." />
        </h2>
        {pendencias.length > 0 ? (
          <span className="text-[0.8125rem] text-muted-foreground">
            {pendencias.length} {pendencias.length === 1 ? "pendência" : "pendências"} em {unidadesComPendencia}{" "}
            {unidadesComPendencia === 1 ? "unidade" : "unidades"}
          </span>
        ) : null}
      </header>

      {!atual ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground sm:px-6">
          Nada pendente por enquanto. Avisaremos aqui quando precisarmos de você.
        </p>
      ) : (
        <>
          <div role="tablist" aria-label="Tipo de pendência" className="mt-4 flex flex-wrap gap-x-7 border-b border-border px-5 sm:px-6">
            {grupos.map(({ tipo, titulo, itens }) => {
              const ativa = tipo === atual.tipo;
              return (
                <button
                  key={tipo}
                  type="button"
                  role="tab"
                  aria-selected={ativa}
                  onClick={() => setAba(tipo)}
                  className={cn(
                    "-mb-px inline-flex items-center gap-2 border-b-[3px] pb-3 font-display text-[0.90625rem] font-medium transition-colors focus-visible:outline-none",
                    ativa ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {titulo}
                  <span
                    className={cn(
                      "inline-flex h-[1.375rem] min-w-[1.375rem] items-center justify-center rounded-full px-1.5 font-display text-xs font-semibold tabular-nums",
                      ativa ? "bg-[#00AFAA] text-white" : "bg-[#F3F3F3] text-muted-foreground",
                    )}
                  >
                    {itens.length}
                  </span>
                </button>
              );
            })}
          </div>

          <ul key={atual.tipo} className="grid animate-fade-in gap-x-10 px-5 pb-3 motion-reduce:animate-none sm:px-6 lg:grid-cols-2">
            {atual.itens.map((item) => {
              const desde = ha(item.atividade.desde);
              return (
                <li key={item.unidade.id} className="flex items-center gap-4 border-b border-border py-4">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[0.9375rem] font-semibold">{item.unidade.nome}</span>
                    <Detalhe {...item} />
                  </span>
                  {desde ? <span className="shrink-0 text-[0.8125rem] text-muted-foreground">{desde}</span> : null}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-[2.125rem] shrink-0 border-primary px-3.5 font-display font-semibold text-primary hover:bg-primary/10 hover:text-primary"
                    onClick={() => onAgir(item.unidade, atual.tipo)}
                  >
                    {atual.botao}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
