"use client";

import { useMemo, useState } from "react";

import { Lock, Search } from "lucide-react";

import { diasDesde } from "@/src/components/cliente/cliente-jornada-ui";
import { formatDiaMes } from "@/src/core/services/cliente-jornada.service";
import { cn } from "@/src/lib/utils";
import type { ClienteAtividadeTipo, ClienteJornada, ClienteJornadaEtapa, ClienteUnidade } from "@/src/types/cliente";

type Tom = "cliente" | "brmed" | "marcada" | "previsto" | "feito" | "bloqueado" | "vazio";
type Celula = { tom: Tom; texto?: string };

// Paleta da marca: concluída em #007891, com o cliente em #00AFAA (pulsando, como o nó de agora
// em "Onde está sua AEP"), com a BR MED em #9BD5E1, data marcada com contorno #7EBFCC.
const TOM_TRECHO: Record<Tom, string> = {
  cliente: "relative z-[1] bg-[#00AFAA] text-white animate-pulso-cliente motion-reduce:animate-none",
  brmed: "bg-[#9BD5E1] text-[#193B4F]",
  marcada: "bg-card text-[#007891] shadow-[inset_0_0_0_1.5px_#7EBFCC]",
  previsto: "bg-[#F3F3F3] text-[#767A7B]",
  feito: "bg-[#007891] text-white",
  bloqueado: "bg-[#F3F3F3] text-[#9EA2A3]",
  vazio: "text-[#BFC3C6] shadow-[inset_0_0_0_1.5px_#DFE0E2]",
};

// Um trecho da barra de progresso. O texto é só o essencial (a coluna já diz a etapa): a data,
// "Previsto" quando está marcado, ou o que falta quando depende do cliente.
function Trecho({ celula, posicao }: { celula: Celula; posicao: "inicio" | "meio" | "fim" }) {
  return (
    <span
      className={cn(
        "flex h-[2.125rem] min-w-0 items-center justify-center px-2 font-display text-[0.78125rem] font-semibold",
        posicao === "inicio" && "rounded-l-full",
        posicao === "fim" && "rounded-r-full",
        TOM_TRECHO[celula.tom],
      )}
    >
      {celula.tom === "bloqueado" ? <Lock className="h-3.5 w-3.5" strokeWidth={2.6} aria-label="Aguarda as etapas anteriores" /> : null}
      {celula.texto ? <span className="truncate">{celula.texto}</span> : null}
    </span>
  );
}

const previsto = (iso: string | null | undefined) => (iso ? `Previsto ${formatDiaMes(iso)}` : undefined);

// Um trecho por etapa, na cor de quem está com ela. É o que mostra, por exemplo, quórum
// batido com a visita ainda sem data: a pendência continua do lado do cliente.
function celulasDaUnidade(unidade: ClienteUnidade): Celula[] {
  const { jornada } = unidade;
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id) ?? null;
  const solicitacao = etapa("solicitacao");
  // Não iniciada fica em cinza: o início programado ainda não é registrado (lacuna L14).
  if (jornada.situacao === "nao_iniciada") {
    return [{ tom: "previsto", texto: "A programar" }, ...Array.from({ length: 4 }, (): Celula => ({ tom: "vazio" }))];
  }
  const celInicio: Celula = { tom: "feito", texto: formatDiaMes(solicitacao?.inicio ?? null) ?? undefined };
  const pendente = (tipo: ClienteAtividadeTipo) => jornada.atividades.some((item) => item.tipo === tipo);
  const visita = etapa("visita");
  const questionario = etapa("questionario");
  const elaboracao = etapa("elaboracao");
  const quorum = unidade.pesquisaEmColeta?.quorum ?? null;

  const celVisita: Celula = (() => {
    if (!visita) return { tom: "vazio", texto: "Sem visita" };
    if (pendente("visita")) return { tom: "cliente", texto: "Agendar" };
    if (visita.status === "concluida") return { tom: "feito", texto: formatDiaMes(jornada.visitaEm ?? visita.fim) ?? undefined };
    if (jornada.visitaEm) return { tom: "marcada", texto: previsto(jornada.visitaEm) };
    return { tom: "vazio" };
  })();

  const celQuestionario: Celula = (() => {
    if (!questionario) return { tom: "vazio", texto: "Sem questionário" };
    if (pendente("questionario")) return { tom: "cliente", texto: quorum ? `${quorum.percentual}% do quórum` : "Respondendo" };
    if (jornada.quorumEm || questionario.status === "concluida") {
      return { tom: "feito", texto: formatDiaMes(jornada.quorumEm ?? questionario.fim) ?? undefined };
    }
    // Data aprovada pelo suporte, ou a véspera da visita quando o envio acompanha a visita.
    if (jornada.questionarioPrevistoEm) return { tom: "marcada", texto: previsto(jornada.questionarioPrevistoEm) };
    return { tom: "vazio" };
  })();

  const celElaboracao: Celula = (() => {
    if (!elaboracao) return { tom: "vazio" };
    if (elaboracao.status === "concluida") return { tom: "feito", texto: formatDiaMes(elaboracao.fim) ?? undefined };
    if (elaboracao.status === "atual") return { tom: "brmed", texto: elaboracao.inicio ? `Desde ${formatDiaMes(elaboracao.inicio)}` : undefined };
    const visitaAberta = visita && visita.status !== "concluida";
    const questionarioAberto = questionario && questionario.status !== "concluida" && !jornada.quorumEm;
    return { tom: visitaAberta || questionarioAberto ? "bloqueado" : "vazio" };
  })();

  const celApresentacao: Celula = (() => {
    if (pendente("apresentacao")) return { tom: "cliente", texto: "Agendar" };
    if (jornada.situacao === "concluida" || etapa("apresentacao")?.status === "concluida") {
      return { tom: "feito", texto: formatDiaMes(jornada.apresentacaoEm) ?? undefined };
    }
    if (jornada.apresentacaoEm) return { tom: "marcada", texto: previsto(jornada.apresentacaoEm) };
    return { tom: "vazio" };
  })();

  return [celInicio, celVisita, celQuestionario, celElaboracao, celApresentacao];
}

// Há quanto tempo a pendência mais antiga do cliente está parada (para ordenar a matriz).
function tempoParado(jornada: ClienteJornada) {
  return Math.max(-1, ...jornada.atividades.map((atividade) => diasDesde(atividade.desde) ?? 0));
}

type Filtro = "todas" | "cliente" | "brmed";

// Primeiro o que depende do cliente, depois o que está com a BR MED; o resto por último.
const ORDEM: Record<ClienteJornada["situacao"], number> = { aguardando_cliente: 0, com_brmed: 1, nao_iniciada: 2, concluida: 3 };

const COLUNAS = "grid-cols-[minmax(0,180px)_minmax(0,1fr)_2.75rem] gap-6";
const ETAPAS = "grid grid-cols-5 gap-1";

// Matriz de trilhas: uma linha por unidade, uma coluna por etapa. Substitui o Gantt na
// visão do cliente e mostra as trilhas paralelas (visita e questionário) lado a lado.
export function ClienteMatrizTrilhas({ unidades, onOpen }: { unidades: ClienteUnidade[]; onOpen: (unidade: ClienteUnidade) => void }) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const contagem = {
    todas: unidades.length,
    cliente: unidades.filter((unidade) => unidade.jornada.situacao === "aguardando_cliente").length,
    brmed: unidades.filter((unidade) => unidade.jornada.situacao === "com_brmed").length,
  };
  const linhas = useMemo(
    () =>
      unidades
        .filter((unidade) =>
          filtro === "todas" ? true : filtro === "cliente" ? unidade.jornada.situacao === "aguardando_cliente" : unidade.jornada.situacao === "com_brmed",
        )
        .sort(
          (a, b) =>
            ORDEM[a.jornada.situacao] - ORDEM[b.jornada.situacao] ||
            tempoParado(b.jornada) - tempoParado(a.jornada) ||
            a.nome.localeCompare(b.nome, "pt-BR"),
        ),
    [unidades, filtro],
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-labelledby="matriz-titulo">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4 sm:px-6">
        <h2 id="matriz-titulo" className="mr-auto font-display text-lg font-semibold">
          Suas avaliações, etapa por etapa
        </h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar unidades">
          {(
            [
              ["todas", "Todas"],
              ["cliente", "Depende de você"],
              ["brmed", "Com a BR MED"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtro === id ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
              )}
            >
              {label} ({contagem[id]})
            </button>
          ))}
        </div>
      </header>

      <div className="overflow-x-auto">
        <div className="min-w-[64rem]">
          <div className={cn("grid border-b border-border px-5 py-3 font-display text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:px-6", COLUNAS)}>
            <span>Unidade</span>
            <span className={cn(ETAPAS, "text-center")}>
              {["Início", "Visita técnica", "Questionário", "Elaboração", "Apresentação"].map((coluna) => (
                <span key={coluna}>{coluna}</span>
              ))}
            </span>
            <span />
          </div>
          {linhas.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">Nenhuma unidade neste filtro.</p>
          ) : (
            <ul className="divide-y divide-border">
              {linhas.map((unidade) => {
                const celulas = celulasDaUnidade(unidade);
                return (
                  <li key={unidade.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(unidade)}
                      className={cn(
                        "group grid w-full items-center px-5 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:px-6",
                        COLUNAS,
                      )}
                    >
                      <span className="truncate font-display text-[0.9375rem] font-semibold" title={unidade.nome}>
                        {unidade.nome}
                      </span>
                      <span className={ETAPAS}>
                        {celulas.map((celula, index) => (
                          <Trecho key={index} celula={celula} posicao={index === 0 ? "inicio" : index === celulas.length - 1 ? "fim" : "meio"} />
                        ))}
                      </span>
                      {/* A lupa convida a abrir o detalhe; a linha inteira continua clicável. */}
                      <span
                        title="Ver detalhes da avaliação"
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-primary transition-colors group-hover:border-primary group-hover:bg-primary/10"
                      >
                        <Search className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.2} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-border px-5 py-3.5 text-xs text-muted-foreground sm:px-6">
        {(
          [
            ["Depende de você", "bg-[#00AFAA]"],
            ["Com a BR MED", "bg-[#9BD5E1]"],
            ["Data marcada", "bg-card shadow-[inset_0_0_0_1.5px_#7EBFCC]"],
            ["Concluída", "bg-[#007891]"],
            ["Aguardando etapas anteriores", "bg-[#F3F3F3]"],
          ] as const
        ).map(([rotulo, cor]) => (
          <span key={rotulo} className="inline-flex items-center gap-1.5">
            <span className={cn("h-3.5 w-7 rounded-full", cor)} />
            {rotulo}
          </span>
        ))}
      </div>
    </section>
  );
}
