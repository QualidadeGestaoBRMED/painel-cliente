"use client";

import { useState } from "react";

import { Check, UserRound } from "lucide-react";

import { Dica, ParticipacaoRing } from "@/src/components/cliente/cliente-quorum";
import { pesquisasDaUnidade } from "@/src/components/cliente/cliente-status";
import { ComQuemEstaModal, RastreioAep } from "@/src/components/cliente/cliente-rastreio";
import { Button } from "@/src/components/ui/button";
import { formatDiaMes } from "@/src/core/services/cliente-jornada.service";
import { cn } from "@/src/lib/utils";
import type { ClienteJornada, ClienteJornadaEtapa, ClienteQuorum, ClienteUnidade } from "@/src/types/cliente";

const numero = new Intl.NumberFormat("pt-BR");

// "Como está a participação", com a coleta aberta ou já encerrada, no mesmo desenho de "Onde está sua AEP": o quórum
// geral em cima e cada grupo (GHE) abaixo, na ordem do número do GHE e na cor de quem ainda precisa agir.
const ordemGhe = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

function BlocoParticipacao({ quorum, onParticipantes }: { quorum: ClienteQuorum; onParticipantes: () => void }) {
  const ghes = [...quorum.ghes].sort((a, b) => ordemGhe.compare(a.nome, b.nome));
  return (
    <section
      className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
      aria-labelledby="participacao-titulo"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="participacao-titulo" className="font-display text-lg font-semibold">
            Como está a participação
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            O quórum é atingido quando cada grupo chega ao mínimo de respostas.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onParticipantes}>
          Ver participantes
        </Button>
      </div>

      <div className="flex flex-col gap-6 md:flex-row md:items-center md:gap-10">
        <ParticipacaoRing percentual={quorum.percentual} atingido={quorum.atingido} />
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
          {[
            { label: "Respostas recebidas", valor: numero.format(quorum.totalRespostas) },
            { label: "Colaboradores convidados", valor: numero.format(quorum.totalColaboradores) },
            {
              label: "Taxa de resposta",
              valor: `${quorum.totalColaboradores > 0 ? Math.round((quorum.totalRespostas / quorum.totalColaboradores) * 100) : 0}%`,
            },
            { label: "GHEs com quórum", valor: `${quorum.ghes.filter((ghe) => ghe.atingido).length} de ${quorum.ghes.length}` },
          ].map((item) => (
            <div key={item.label}>
              <dt className="text-sm text-muted-foreground">{item.label}</dt>
              <dd className="mt-2 font-display text-[2rem] font-semibold leading-none tabular-nums">{item.valor}</dd>
            </div>
          ))}
        </dl>
      </div>

      {ghes.length > 0 ? (
        <div className="space-y-4 border-t border-border pt-6">
          <h4 className="flex items-center gap-1.5 font-display text-base font-semibold">
            Por grupo (GHE)
            <Dica texto="Cada grupo mostra as respostas recebidas sobre o mínimo necessário para o quórum, e não sobre o total de convidados. Ao chegar no mínimo, o grupo atinge o quórum, mesmo que nem todos os convidados tenham respondido." />
          </h4>
          <ul className="space-y-3.5">
            {ghes.map((ghe) => {
              const percentual = ghe.meta > 0 ? Math.min(100, (ghe.respostas / ghe.meta) * 100) : 0;
              const faltam = Math.max(0, ghe.meta - ghe.respostas);
              return (
                <li
                  key={ghe.nome}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)_110px_140px]"
                >
                  <span className="truncate font-display text-[0.9375rem] font-semibold" title={ghe.nome}>
                    {ghe.nome}
                  </span>
                  <span
                    className="col-span-2 row-start-2 block h-3 overflow-hidden rounded-full bg-muted sm:col-span-1 sm:row-start-auto"
                    aria-hidden="true"
                  >
                    <span
                      className={cn("block h-full rounded-full", ghe.atingido ? "bg-primary" : "bg-aviso")}
                      style={{ width: `${percentual}%` }}
                    />
                  </span>
                  <span className="text-right text-sm tabular-nums text-muted-foreground">
                    {numero.format(ghe.respostas)} / {numero.format(ghe.meta)} mín.
                  </span>
                  <span
                    className={cn(
                      "hidden h-6 items-center justify-self-start whitespace-nowrap rounded-full px-2.5 text-xs font-medium sm:inline-flex",
                      ghe.atingido ? "bg-[#E4F3EA] text-[#1E7A4A]" : "bg-aviso/15 text-critico",
                    )}
                  >
                    {ghe.atingido ? "Quórum atingido" : `Faltam ${numero.format(faltam)}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-primary" />
          Quórum atingido
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-aviso" />
          Abaixo do mínimo · depende da sua equipe
        </span>
      </div>
    </section>
  );
}

type Tarefa = { label: string; detalhe: string; estado: "feito" | "pendente" | "bloqueado"; data?: "visita" | "apresentacao" };

function tarefasDoCliente(jornada: ClienteJornada): Tarefa[] {
  const tarefas: Tarefa[] = [];
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id);
  const visita = etapa("visita");
  if (visita) {
    tarefas.push(
      jornada.visitaEm
        ? {
            label: "Agendar a visita técnica",
            detalhe: `Feito · visita em ${formatDiaMes(jornada.visitaEm)}`,
            estado: "feito",
          }
        : visita.status === "concluida"
          ? { label: "Agendar a visita técnica", detalhe: "Feito", estado: "feito" }
          : visita.status === "atual"
            ? {
                label: "Agendar a visita técnica",
                detalhe: "Precisamos dessa data para dar continuidade à sua AEP",
                estado: "pendente",
                data: "visita",
              }
            : { label: "Agendar a visita técnica", detalhe: "Liberado mais adiante", estado: "bloqueado" },
    );
  }
  const questionario = etapa("questionario");
  if (questionario) {
    tarefas.push(
      questionario.status === "concluida" || jornada.quorumEm
        ? {
            label: "Engajar os participantes no questionário",
            detalhe: jornada.quorumEm ? `Feito · quórum atingido em ${formatDiaMes(jornada.quorumEm)}` : "Feito",
            estado: "feito",
          }
        : {
            label: "Engajar os participantes no questionário",
            detalhe: questionario.status === "atual" ? "Em andamento · lembre os participantes" : "Liberado mais adiante",
            estado: questionario.status === "atual" ? "pendente" : "bloqueado",
          },
    );
  }
  const apresentacao = etapa("apresentacao");
  // Sem apresentação, não há data para o cliente escolher: a AEP é entregue quando fica pronta.
  if (jornada.semApresentacaoEm) return tarefas;
  tarefas.push(
    jornada.situacao === "concluida"
      ? { label: "Agendar a apresentação", detalhe: "Feito · AEP entregue", estado: "feito" }
      : jornada.apresentacaoEm
        ? {
            label: "Agendar a apresentação",
            detalhe: `Feito · marcada para ${formatDiaMes(jornada.apresentacaoEm)}`,
            estado: "feito",
          }
        : apresentacao?.status === "atual"
          ? {
              label: "Agendar a apresentação",
              detalhe: "A AEP é entregue na apresentação",
              estado: "pendente",
              data: "apresentacao",
            }
          : { label: "Agendar a apresentação", detalhe: "Liberado ao fim da elaboração", estado: "bloqueado" },
  );
  return tarefas;
}

function SuasAtividades({
  jornada,
  onEscolherData,
}: {
  jornada: ClienteJornada;
  onEscolherData: (tipo: "visita" | "apresentacao") => void;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm" aria-labelledby="suas-atividades-titulo">
      <h3 id="suas-atividades-titulo" className="font-display text-lg font-semibold">
        Suas atividades
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">O que a BR MED precisa de você para entregar a AEP.</p>
      <ul className="mt-4 space-y-2">
        {tarefasDoCliente(jornada).map((tarefa) => (
          <li
            key={tarefa.label}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3.5",
              tarefa.estado === "pendente" ? "border-l-4 border-aviso bg-aviso/15" : "border border-border",
              tarefa.estado === "bloqueado" && "opacity-65",
            )}
          >
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white",
                tarefa.estado === "feito"
                  ? "bg-[#2CAD6E]"
                  : tarefa.estado === "pendente"
                    ? "bg-aviso"
                    : "border-2 border-border bg-card",
              )}
            >
              {tarefa.estado === "feito" ? (
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : tarefa.estado === "pendente" ? (
                "!"
              ) : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[0.9375rem] font-semibold">{tarefa.label}</span>
              <span
                className={cn(
                  "mt-0.5 block text-[0.8125rem]",
                  tarefa.estado === "pendente" ? "text-critico" : "text-muted-foreground",
                )}
              >
                {tarefa.detalhe}
              </span>
            </span>
            {tarefa.data ? (
              <Button size="sm" className="shrink-0" onClick={() => onEscolherData(tarefa.data as "visita" | "apresentacao")}>
                Ver datas
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AvaliacaoGeral({
  unidade,
  onEscolherData,
  onParticipantes,
}: {
  unidade: ClienteUnidade;
  onEscolherData: (tipo: "visita" | "apresentacao") => void;
  onParticipantes: () => void;
}) {
  const [detalhes, setDetalhes] = useState(false);
  // A participação continua visível depois do quórum.
  const quorum = pesquisasDaUnidade(unidade).find((item) => item.pesquisa.quorum)?.pesquisa.quorum ?? null;
  return (
    <div className="space-y-5">
      {/* Primeiro, onde está a AEP; depois o que pede atenção agora (quórum ou a faixa da situação). */}
      <RastreioAep
        unidade={unidade}
        onDetalhes={() => setDetalhes(true)}
        onAgir={(tipo) => (tipo === "questionario" ? onParticipantes() : onEscolherData(tipo))}
      />
      <ComQuemEstaModal unidade={unidade} aberto={detalhes} onClose={() => setDetalhes(false)} />

      {quorum ? <BlocoParticipacao quorum={quorum} onParticipantes={onParticipantes} /> : null}

      <SuasAtividades jornada={unidade.jornada} onEscolherData={onEscolherData} />

      <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <UserRound className="h-3.5 w-3.5" />
        Dúvidas sobre a avaliação? Fale com o seu gestor de conta BR MED.
      </p>
    </div>
  );
}
