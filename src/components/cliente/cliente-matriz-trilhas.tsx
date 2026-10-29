"use client";

import { useMemo, useState } from "react";

import { ChevronRight, Lock, Search } from "lucide-react";

import { diasDesde } from "@/src/components/cliente/cliente-jornada-ui";
import { formatDiaMes } from "@/src/core/services/cliente-jornada.service";
import { cn } from "@/src/lib/utils";
import type { ClienteAtividadeTipo, ClienteJornada, ClienteJornadaEtapa, ClienteUnidade, ClienteVisita } from "@/src/types/cliente";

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

// Coluna Visitas: segue a visita em aberto (só há uma por vez); com mais de uma, conta as feitas.
function celulaVisitas(visitas: ClienteVisita[], comCliente: boolean): Celula {
  const aberta = visitas.find((visita) => visita.status !== "realizada");
  const realizadas = visitas.filter((visita) => visita.status === "realizada");
  const contador = visitas.length > 1 ? ` · ${realizadas.length}/${visitas.length}` : "";
  if (comCliente || aberta?.status === "aguardando_cliente") return { tom: "cliente", texto: `Agendar${contador}` };
  if (aberta?.status === "marcada") return { tom: "marcada", texto: `${previsto(aberta.data) ?? "Marcada"}${contador}` };
  if (aberta) return { tom: "brmed", texto: `A agendar${contador}` };
  return { tom: "feito", texto: `${formatDiaMes(realizadas.at(-1)?.data ?? null) ?? "Feita"}${contador}` };
}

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
  const celInicio: Celula = {
    tom: "feito",
    texto: formatDiaMes(solicitacao?.inicio ?? null) ?? undefined,
  };
  const pendente = (tipo: ClienteAtividadeTipo) => jornada.atividades.some((item) => item.tipo === tipo);
  const visita = etapa("visita");
  const questionario = etapa("questionario");
  const elaboracao = etapa("elaboracao");
  const quorum = unidade.pesquisaEmColeta?.quorum ?? null;

  const celVisita: Celula = (() => {
    if (jornada.visitas?.length) return celulaVisitas(jornada.visitas, pendente("visita"));
    // Sem visita contratada não há o que esperar: a etapa já conta como resolvida.
    if (!visita) return { tom: "feito", texto: "Sem visita" };
    if (pendente("visita")) return { tom: "cliente", texto: "Agendar" };
    if (visita.status === "concluida")
      return {
        tom: "feito",
        texto: formatDiaMes(jornada.visitaEm ?? visita.fim) ?? undefined,
      };
    if (jornada.visitaEm) return { tom: "marcada", texto: previsto(jornada.visitaEm) };
    return { tom: "vazio" };
  })();

  const celQuestionario: Celula = (() => {
    if (!questionario) return { tom: "vazio", texto: "Sem questionário" };
    if (pendente("questionario"))
      return {
        tom: "cliente",
        texto: quorum ? `${quorum.percentual}% do quórum` : "Respondendo",
      };
    if (jornada.quorumEm || questionario.status === "concluida") {
      return {
        tom: "feito",
        texto: formatDiaMes(jornada.quorumEm ?? questionario.fim) ?? undefined,
      };
    }
    // Data aprovada pelo suporte, ou a véspera da visita quando o envio acompanha a visita.
    if (jornada.questionarioPrevistoEm)
      return {
        tom: "marcada",
        texto: previsto(jornada.questionarioPrevistoEm),
      };
    return { tom: "vazio" };
  })();

  const celElaboracao: Celula = (() => {
    if (!elaboracao) return { tom: "vazio" };
    if (elaboracao.status === "concluida") return { tom: "feito", texto: formatDiaMes(elaboracao.fim) ?? undefined };
    if (elaboracao.status === "atual")
      return {
        tom: "brmed",
        texto: elaboracao.inicio ? `Desde ${formatDiaMes(elaboracao.inicio)}` : undefined,
      };
    const visitaAberta = visita && visita.status !== "concluida";
    const questionarioAberto = questionario && questionario.status !== "concluida" && !jornada.quorumEm;
    return { tom: visitaAberta || questionarioAberto ? "bloqueado" : "vazio" };
  })();

  const celApresentacao: Celula = (() => {
    if (pendente("apresentacao")) return { tom: "cliente", texto: "Agendar" };
    if (jornada.situacao === "concluida" || etapa("apresentacao")?.status === "concluida") {
      return {
        tom: "feito",
        texto: formatDiaMes(jornada.apresentacaoEm) ?? undefined,
      };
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
const ORDEM: Record<ClienteJornada["situacao"], number> = {
  aguardando_cliente: 0,
  com_brmed: 1,
  nao_iniciada: 2,
  concluida: 3,
};

const COLUNAS = "grid-cols-[minmax(0,180px)_minmax(0,1fr)_2.75rem] gap-6";
const ETAPAS = "grid grid-cols-5 gap-1";

// Grupo de unidades na visão operacional: as linhas são as mesmas do cliente, sob o nome do grupo.
export type MatrizGrupo = {
  id: string;
  nome: string;
  unidades: ClienteUnidade[];
  acao?: React.ReactNode;
};

// O mesmo desenho serve ao cliente (as unidades dele) e ao operacional (todas, agrupadas por grupo).
const TEXTOS = {
  cliente: {
    titulo: "Suas avaliações, etapa por etapa",
    comCliente: "Depende de você",
  },
  operacional: {
    titulo: "Avaliações por grupo, etapa por etapa",
    comCliente: "Com o cliente",
  },
} as const;

function ordenar(unidades: ClienteUnidade[], filtro: Filtro) {
  return unidades
    .filter((unidade) => (filtro === "todas" ? true : filtro === "cliente" ? unidade.jornada.situacao === "aguardando_cliente" : unidade.jornada.situacao === "com_brmed"))
    .sort((a, b) => ORDEM[a.jornada.situacao] - ORDEM[b.jornada.situacao] || tempoParado(b.jornada) - tempoParado(a.jornada) || a.nome.localeCompare(b.nome, "pt-BR"));
}

function LinhaUnidade({ unidade, onOpen }: { unidade: ClienteUnidade; onOpen: (unidade: ClienteUnidade) => void }) {
  const celulas = celulasDaUnidade(unidade);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(unidade)}
        className={cn("group grid w-full items-center px-5 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:px-6", COLUNAS)}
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
}

// Cabeçalho do grupo, como a linha de total de uma tabela dinâmica: abre e fecha as unidades dele.
function CabecalhoGrupo({ grupo, linhas, aberto, onAlternar }: { grupo: MatrizGrupo; linhas: number; aberto: boolean; onAlternar: () => void }) {
  return (
    <div className="flex items-center gap-3 border-b border-border bg-muted/50 px-5 py-2.5 sm:px-6">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={aberto}
        className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-90")} />
        <span className="truncate font-display text-[0.9375rem] font-semibold">{grupo.nome}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          BR NET {grupo.id} · {linhas} {linhas === 1 ? "unidade" : "unidades"}
        </span>
      </button>
      {grupo.acao}
    </div>
  );
}

// Legenda recolhida numa pílula, como o botão do guia: abre ao passar o mouse (ou no foco, ou
// num toque no celular), sem ocupar a linha dos filtros o tempo todo.
function Legenda({ comCliente }: { comCliente: string }) {
  const [aberta, setAberta] = useState(false);
  const itens = [
    [comCliente, "bg-[#00AFAA]"],
    ["Com a BR MED", "bg-[#9BD5E1]"],
    ["Data marcada", "bg-card shadow-[inset_0_0_0_1.5px_#7EBFCC]"],
    ["Concluída", "bg-[#007891]"],
    ["Aguardando etapas anteriores", "bg-[#F3F3F3]"],
  ] as const;
  const rotulo = (
    <>
      <span className="flex" aria-hidden="true">
        {itens.slice(0, 4).map(([nome, cor]) => (
          <span key={nome} className={cn("-ml-1 h-3 w-3 rounded-full ring-2 ring-card first:ml-0", cor)} />
        ))}
      </span>
      Legenda
    </>
  );
  // A pílula fechada reserva o lugar na linha; aberta, ela flutua por cima dos filtros sem empurrá-los.
  return (
    <div className="relative shrink-0">
      <span aria-hidden="true" className="invisible inline-flex h-9 items-center gap-1.5 border border-transparent px-3 text-xs font-medium">
        {rotulo}
      </span>
      <button
        type="button"
        onClick={() => setAberta((atual) => !atual)}
        aria-expanded={aberta}
        aria-label="Legenda das cores"
        className="group absolute right-0 top-0 z-10 inline-flex h-9 items-center overflow-hidden rounded-full border border-border bg-card px-3 text-xs text-muted-foreground shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {/* Ancorada à direita: ao abrir, a pílula cresce para a esquerda, como o botão do guia. */}
        <span
          className={cn(
            "flex max-w-0 items-center gap-x-4 overflow-hidden whitespace-nowrap pr-0 opacity-0 transition-[max-width,opacity,padding] duration-300 ease-out group-hover:max-w-[60rem] group-hover:pr-4 group-hover:opacity-100 group-focus-visible:max-w-[60rem] group-focus-visible:pr-4 group-focus-visible:opacity-100",
            aberta && "max-w-[60rem] pr-4 opacity-100",
          )}
        >
          {itens.map(([nome, cor]) => (
            <span key={nome} className="inline-flex items-center gap-1.5">
              <span className={cn("h-3 w-6 rounded-full", cor)} />
              {nome}
            </span>
          ))}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-medium">{rotulo}</span>
      </button>
    </div>
  );
}

// Matriz de trilhas: uma linha por unidade, uma coluna por etapa. Substitui o Gantt na
// visão do cliente e mostra as trilhas paralelas (visita e questionário) lado a lado.
// Com `grupos`, as unidades vêm agrupadas por grupo (visão operacional).
export function ClienteMatrizTrilhas({
  unidades,
  grupos,
  visao = "cliente",
  busca,
  onOpen,
}: {
  unidades?: ClienteUnidade[];
  grupos?: MatrizGrupo[];
  visao?: keyof typeof TEXTOS;
  // Campo de busca da página, posto na linha dos filtros.
  busca?: React.ReactNode;
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const textos = TEXTOS[visao];
  const todas = useMemo(() => unidades ?? grupos?.flatMap((grupo) => grupo.unidades) ?? [], [unidades, grupos]);
  const contagem = {
    todas: todas.length,
    cliente: todas.filter((unidade) => unidade.jornada.situacao === "aguardando_cliente").length,
    brmed: todas.filter((unidade) => unidade.jornada.situacao === "com_brmed").length,
  };
  const linhas = useMemo(() => ordenar(todas, filtro), [todas, filtro]);
  // Grupos sem unidade no filtro somem; os que têm algo com o cliente vêm primeiro, como as linhas.
  const blocos = useMemo(
    () =>
      (grupos ?? [])
        .map((grupo) => ({ grupo, linhas: ordenar(grupo.unidades, filtro) }))
        .filter((bloco) => bloco.linhas.length > 0)
        .sort((a, b) => ORDEM[a.linhas[0].jornada.situacao] - ORDEM[b.linhas[0].jornada.situacao] || a.grupo.nome.localeCompare(b.grupo.nome, "pt-BR")),
    [grupos, filtro],
  );
  const alternar = (id: string) =>
    setFechados((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  const vazio = grupos ? blocos.length === 0 : linhas.length === 0;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="matriz-titulo">
      <h2 id="matriz-titulo" className="font-display text-xl font-semibold leading-tight tracking-tight">
        {textos.titulo}
      </h2>
      {/* Busca, filtros e legenda numa linha só, fora do cartão: dentro dele fica apenas a tabela. */}
      <div className="flex flex-wrap items-center gap-3">
        {busca}
        <div className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar unidades">
          {grupos && blocos.length > 1 ? (
            <button
              type="button"
              onClick={() => setFechados(fechados.size > 0 ? new Set() : new Set(blocos.map((bloco) => bloco.grupo.id)))}
              className="mr-1 text-[0.8125rem] font-medium text-primary hover:underline"
            >
              {fechados.size > 0 ? "Expandir todos" : "Recolher todos"}
            </button>
          ) : null}
          {(
            [
              ["todas", "Todas"],
              ["cliente", textos.comCliente],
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
        <Legenda comCliente={textos.comCliente} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <div className="min-w-[64rem]">
            <div className={cn("grid border-b border-border px-5 py-3 font-display text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:px-6", COLUNAS)}>
              <span>Unidade</span>
              <span className={cn(ETAPAS, "text-center")}>
                {["Início", "Visitas", "Questionário", "Elaboração", "Apresentação"].map((coluna) => (
                  <span key={coluna}>{coluna}</span>
                ))}
              </span>
              <span />
            </div>
            {vazio ? (
              <p className="px-6 py-10 text-center text-sm text-muted-foreground">Nenhuma unidade neste filtro.</p>
            ) : grupos ? (
              blocos.map(({ grupo, linhas: doGrupo }) => {
                const aberto = !fechados.has(grupo.id);
                return (
                  <div key={grupo.id}>
                    <CabecalhoGrupo grupo={grupo} linhas={doGrupo.length} aberto={aberto} onAlternar={() => alternar(grupo.id)} />
                    {aberto ? (
                      <ul className="divide-y divide-border border-b border-border">
                        {doGrupo.map((unidade) => (
                          <LinhaUnidade key={unidade.id} unidade={unidade} onOpen={onOpen} />
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <ul className="divide-y divide-border">
                {linhas.map((unidade) => (
                  <LinhaUnidade key={unidade.id} unidade={unidade} onOpen={onOpen} />
                ))}
              </ul>
            )}
          </div>
        </div>

      </div>
    </section>
  );
}
