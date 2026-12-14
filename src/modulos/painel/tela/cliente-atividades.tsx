"use client";

import { useState } from "react";

import { diasDesde } from "@/src/modulos/painel/tela/cliente-jornada-ui";
import { Ajuda } from "@/src/compartilhado/ui/ajuda";
import { Button } from "@/src/compartilhado/ui/button";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteAtividade, ClienteAtividadeTipo, ClienteUnidade } from "@/src/modulos/painel/tipos";

const numero = new Intl.NumberFormat("pt-BR");

// O cliente agenda a visita (a BR MED combina a data com ele fora do painel) e engaja; quem responde
// o questionário são os participantes da equipe dele.
const GRUPOS: Array<{ tipo: ClienteAtividadeTipo; titulo: string; botao: string }> = [
  { tipo: "visita", titulo: "Agendar visita técnica", botao: "Ver unidade" },
  { tipo: "questionario", titulo: "Engajar participantes", botao: "Ver participantes" },
];

type Pendencia = { unidade: ClienteUnidade; atividade: ClienteAtividade };

// Grupo com muitas unidades: a lista abre com as primeiras (as que esperam há mais tempo) e um "ver mais",
// como a matriz. Seis = três linhas nas duas colunas.
const PRIMEIRAS = 6;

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
  verParticipantes,
  onAgir,
}: {
  unidades: ClienteUnidade[];
  // Sem a aba Participantes (perfil sem a funcionalidade), o questionário também só abre a unidade.
  verParticipantes: boolean;
  onAgir: (unidade: ClienteUnidade, tipo: ClienteAtividadeTipo) => void;
}) {
  const pendencias: Pendencia[] = unidades.flatMap((unidade) => unidade.jornada.atividades.map((atividade) => ({ unidade, atividade })));
  const grupos = GRUPOS.map((grupo) => ({
    ...grupo,
    botao: grupo.tipo === "questionario" && !verParticipantes ? "Ver unidade" : grupo.botao,
    itens: pendencias
      .filter((item) => item.atividade.tipo === grupo.tipo)
      .sort((a, b) => String(a.atividade.desde ?? "").localeCompare(String(b.atividade.desde ?? ""))),
  })).filter((grupo) => grupo.itens.length > 0);

  const [aba, setAba] = useState<ClienteAtividadeTipo | null>(null);
  const [todas, setTodas] = useState(false);
  const atual = grupos.find((grupo) => grupo.tipo === aba) ?? grupos[0];
  const visiveis = atual ? (todas ? atual.itens : atual.itens.slice(0, PRIMEIRAS)) : [];

  const unidadesComPendencia = new Set(pendencias.map((item) => item.unidade.id)).size;

  return (
    <section data-tour="pendencias" className="flex flex-col gap-3" aria-labelledby="pendencias-titulo">
      <h2 id="pendencias-titulo" className="flex items-center gap-1.5 text-[17px] font-medium leading-tight tracking-[-0.01em] text-[#193B4F] dark:text-foreground">
        O que a BR MED aguarda de você
        <Ajuda rotulo="Sobre as pendências" texto="Essas pendências impedem o avanço da sua demanda." />
      </h2>

      {!atual ? (
        <p className="rounded-2xl border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground shadow-sm sm:px-6">
          Nada pendente por enquanto. Avisaremos aqui quando precisarmos de você.
        </p>
      ) : (
        <>
          {/* Resumo e tipos de pendência numa linha só, fora do cartão: dentro dele fica apenas a lista. */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13px] text-[#767A7B] dark:text-muted-foreground">
              {pendencias.length} {pendencias.length === 1 ? "pendência" : "pendências"} em {unidadesComPendencia}{" "}
              {unidadesComPendencia === 1 ? "unidade" : "unidades"}
            </span>
            <div role="tablist" aria-label="Tipo de pendência" className="ml-auto flex flex-wrap gap-2">
              {grupos.map(({ tipo, titulo, itens }) => {
                const ativa = tipo === atual.tipo;
                return (
                  <button
                    key={tipo}
                    type="button"
                    role="tab"
                    aria-selected={ativa}
                    onClick={() => {
                      setAba(tipo);
                      setTodas(false);
                    }}
                    className={cn(
                      "inline-flex h-9 items-center rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      ativa ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
                    )}
                  >
                    {titulo} ({itens.length})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cada pendência num cartão próprio: em duas colunas, fica claro onde uma termina e a outra começa. */}
          <ul key={atual.tipo} className="grid animate-fade-in gap-3 motion-reduce:animate-none lg:grid-cols-2">
            {visiveis.map((item) => {
              const desde = ha(item.atividade.desde);
              return (
                <li
                  key={item.unidade.id}
                  className="flex items-center gap-4 rounded-xl border border-[#DFE0E2] bg-white px-[22px] py-4 dark:border-border dark:bg-card"
                >
                  <span className="min-w-0 flex-1">
                    {/* O tempo esperando fica ao lado do nome da unidade. */}
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate text-[14px] font-medium text-[#193B4F] dark:text-foreground" title={item.unidade.nome}>
                        {item.unidade.nome}
                      </span>
                      {desde ? <span className="shrink-0 text-[12.5px] text-[#767A7B] dark:text-muted-foreground">{desde}</span> : null}
                    </span>
                    <Detalhe {...item} />
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-[2.125rem] shrink-0 border-primary px-3.5 text-[13px] font-medium text-primary hover:bg-primary/10 hover:text-primary"
                    onClick={() => onAgir(item.unidade, atual.tipo)}
                  >
                    {atual.botao}
                  </Button>
                </li>
              );
            })}
          </ul>
          {atual.itens.length > PRIMEIRAS ? (
            // Link de texto, centralizado, sem cara de botão (o mesmo da matriz).
            <div className="text-center">
              <button
                type="button"
                onClick={() => setTodas((valor) => !valor)}
                aria-expanded={todas}
                className="text-[13px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {todas ? "Ver menos" : `Ver mais (${atual.itens.length - PRIMEIRAS})`}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
