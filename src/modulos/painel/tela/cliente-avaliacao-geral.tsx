"use client";

import { useState } from "react";

import { Check, ChevronDown, Loader2, UserRound } from "lucide-react";

import { Dica, ParticipacaoRing } from "@/src/modulos/painel/tela/cliente-quorum";
import { pesquisasDaUnidade } from "@/src/modulos/painel/tela/cliente-status";
import { ComQuemEstaModal, RastreioAep } from "@/src/modulos/painel/tela/cliente-rastreio";
import { Button } from "@/src/compartilhado/ui/button";
import { formatDiaMes } from "@/src/modulos/painel/dominio/jornada";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteJornada, ClienteJornadaEtapa, ClienteQuorum, ClienteSetor, ClienteUnidade } from "@/src/modulos/painel/tipos";

const numero = new Intl.NumberFormat("pt-BR");

// "Como está a participação", com a coleta aberta ou já encerrada, no mesmo desenho de "Onde está sua AEP": o quórum
// geral em cima e cada grupo (GHE) abaixo, na ordem do número do GHE e na cor de quem ainda precisa agir.
const ordemGhe = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

// Colunas da linha do GHE (nome · barra · respostas/mínimo · selo), repetidas nos setores para que
// o detalhe nunca fique mais largo que o GHE.
const GRADE_DO_GHE = "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)_110px_140px]";

// Setores de cada GHE (respostas sobre o total do setor), lidos do COPSOQ na primeira vez que o cliente
// expande um GHE. O quórum continua por GHE: o setor é só para ver onde falta resposta.
type Setores = { estado: "carregando" } | { estado: "erro" } | { estado: "pronto"; porGhe: Record<string, ClienteSetor[]> };

function useSetores(pesquisaId: string) {
  const [setores, setSetores] = useState<Setores | null>(null);
  const carregar = () => {
    if (setores && setores.estado !== "erro") return;
    setSetores({ estado: "carregando" });
    fetch(`/api/quorum-setores?cardId=${encodeURIComponent(pesquisaId)}`, { cache: "no-store" })
      .then((resposta) => (resposta.ok ? (resposta.json() as Promise<{ setores: Record<string, ClienteSetor[]> }>) : Promise.reject()))
      .then((corpo) => setSetores({ estado: "pronto", porGhe: corpo.setores }))
      .catch(() => setSetores({ estado: "erro" }));
  };
  return { setores, carregar };
}

function SetoresDoGhe({ setores, ghe }: { setores: Setores | null; ghe: string }) {
  if (!setores || setores.estado === "carregando") {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando setores…
      </p>
    );
  }
  if (setores.estado === "erro") return <p className="text-xs text-muted-foreground">Não foi possível carregar os setores agora.</p>;
  const lista = setores.porGhe[ghe] ?? [];
  if (lista.length === 0) return <p className="text-xs text-muted-foreground">Sem setores cadastrados neste GHE.</p>;
  return (
    <div>
      <ul>
        {lista.map((setor, index) => {
          const percentual = setor.colaboradores > 0 ? Math.min(100, (setor.respostas / setor.colaboradores) * 100) : 0;
          const ultimo = index === lista.length - 1;
          return (
            // A mesma grade da linha do GHE (nome · barra · números): o setor nunca passa da largura do pai.
            <li key={setor.nome} className={cn("grid items-center gap-x-4", GRADE_DO_GHE)}>
              <span className="relative flex h-8 min-w-0 items-center pl-6 text-[13px] text-muted-foreground" title={setor.nome}>
                {/* Ramo da árvore: o traço vertical desce até o meio no último setor, e o horizontal liga ao nome. */}
                <span aria-hidden="true" className={cn("absolute left-2 top-0 w-px bg-[#C3CED3]", ultimo ? "h-1/2" : "h-full")} />
                <span aria-hidden="true" className="absolute left-2 top-1/2 h-px w-3 bg-[#C3CED3]" />
                <span className="truncate">{setor.nome}</span>
              </span>
              <span
                className="col-span-2 row-start-2 block h-1.5 overflow-hidden rounded-full bg-[#E3E9EC] sm:col-span-1 sm:row-start-auto dark:bg-muted"
                aria-hidden="true"
              >
                <span className="block h-full rounded-full bg-[#7FB7C4]" style={{ width: `${percentual}%` }} />
              </span>
              {/* Mesmas colunas da conta do GHE: o número alinhado à direita, o verbo na coluna do selo. */}
              <span className="text-right text-xs tabular-nums text-muted-foreground">
                {numero.format(setor.respostas)} / {numero.format(setor.colaboradores)}
                <span className="sm:hidden"> {setor.colaboradores === 1 ? "respondeu" : "responderam"}</span>
              </span>
              <span className="hidden text-xs text-muted-foreground sm:block">{setor.colaboradores === 1 ? "respondeu" : "responderam"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BlocoParticipacao({ quorum, pesquisaId, onParticipantes }: { quorum: ClienteQuorum; pesquisaId: string; onParticipantes?: () => void }) {
  const ghes = [...quorum.ghes].sort((a, b) => ordemGhe.compare(a.nome, b.nome));
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const { setores, carregar } = useSetores(pesquisaId);
  const alternar = (nome: string) => {
    if (!abertos.has(nome)) carregar();
    // Atualização pelo valor atual: dois cliques seguidos não se sobrescrevem.
    setAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(nome)) proximo.delete(nome);
      else proximo.add(nome);
      return proximo;
    });
  };
  const todosAbertos = ghes.length > 0 && ghes.every((ghe) => abertos.has(ghe.nome));
  const alternarTodos = () => {
    if (todosAbertos) return setAbertos(new Set());
    carregar();
    setAbertos(new Set(ghes.map((ghe) => ghe.nome)));
  };
  return (
    <section
      data-tour="modal-participacao"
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
        {onParticipantes ? (
          <Button variant="outline" size="sm" onClick={onParticipantes}>
            Ver participantes
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-6 md:flex-row md:items-center md:gap-10">
        <ParticipacaoRing percentual={quorum.percentual} />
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 font-display text-base font-semibold">
              Por grupo (GHE)
              <Dica texto="Cada grupo mostra as respostas recebidas sobre o mínimo necessário para o quórum, e não sobre o total de convidados. Ao chegar no mínimo, o grupo atinge o quórum, mesmo que nem todos os convidados tenham respondido. Clique no grupo para ver as respostas de cada setor." />
            </h4>
            {ghes.length > 1 ? (
              <button
                type="button"
                onClick={alternarTodos}
                aria-expanded={todosAbertos}
                className="text-[13px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {todosAbertos ? "Recolher todos" : "Expandir todos"}
              </button>
            ) : null}
          </div>
          <ul className="space-y-3.5">
            {ghes.map((ghe) => {
              const percentual = ghe.meta > 0 ? Math.min(100, (ghe.respostas / ghe.meta) * 100) : 0;
              const faltam = Math.max(0, ghe.meta - ghe.respostas);
              const aberto = abertos.has(ghe.nome);
              return (
                // GHE aberto ganha um fundo que envolve ele e os setores: fica claro onde cada grupo começa e termina.
                <li
                  key={ghe.nome}
                  className={cn("rounded-xl transition-colors", aberto && "-mx-3 bg-[#F4F7F8] px-3 py-3 dark:bg-muted/40")}
                >
                  <button
                    type="button"
                    onClick={() => alternar(ghe.nome)}
                    aria-expanded={aberto}
                    className={cn(
                      "grid w-full items-center gap-x-4 gap-y-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      GRADE_DO_GHE,
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-display text-[0.9375rem] font-semibold" title={ghe.nome}>
                      <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")} aria-hidden="true" />
                      <span className="truncate">{ghe.nome}</span>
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
                  </button>
                  {aberto ? (
                    <div className="mt-2">
                      <SetoresDoGhe setores={setores} ghe={ghe.nome} />
                    </div>
                  ) : null}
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

type Tarefa = { label: string; detalhe: string; estado: "feito" | "pendente" | "bloqueado" };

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
                detalhe: "A BR MED vai combinar a data com você para dar continuidade à sua AEP",
                estado: "pendente",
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
  return tarefas;
}

function SuasAtividades({ jornada }: { jornada: ClienteJornada }) {
  return (
    <section data-tour="modal-atividades" className="rounded-2xl border border-border bg-card p-6 shadow-sm" aria-labelledby="suas-atividades-titulo">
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
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AvaliacaoGeral({
  unidade,
  onParticipantes,
}: {
  unidade: ClienteUnidade;
  // Sem ela (perfil sem a funcionalidade Participantes), nada leva à lista de participantes.
  onParticipantes?: () => void;
}) {
  const [detalhes, setDetalhes] = useState(false);
  // A participação continua visível depois do quórum.
  const comQuorum = pesquisasDaUnidade(unidade).find((item) => item.pesquisa.quorum)?.pesquisa ?? null;
  const quorum = comQuorum?.quorum ?? null;
  return (
    <div className="space-y-5">
      {/* Primeiro, onde está a AEP; depois o que pede atenção agora (quórum ou a faixa da situação). */}
      <RastreioAep
        unidade={unidade}
        onDetalhes={() => setDetalhes(true)}
        onAgir={onParticipantes}
      />
      <ComQuemEstaModal unidade={unidade} aberto={detalhes} onClose={() => setDetalhes(false)} />

      {comQuorum && quorum ? <BlocoParticipacao quorum={quorum} pesquisaId={comQuorum.id} onParticipantes={onParticipantes} /> : null}

      <SuasAtividades jornada={unidade.jornada} />

      <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <UserRound className="h-3.5 w-3.5" />
        Dúvidas sobre a avaliação? Fale com o seu gestor de conta BR MED.
      </p>
    </div>
  );
}
