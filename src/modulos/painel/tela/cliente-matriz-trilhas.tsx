"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { Lock, Search } from "lucide-react";

import { diasDesde } from "@/src/modulos/painel/tela/cliente-jornada-ui";
import { formatDiaMes } from "@/src/modulos/painel/dominio/jornada";
import { cn } from "@/src/compartilhado/utils";
import type { ClienteAtividadeTipo, ClienteJornada, ClienteJornadaEtapa, ClienteUnidade } from "@/src/modulos/painel/tipos";

type Tom = "cliente" | "brmed" | "marcada" | "previsto" | "feito" | "bloqueado" | "vazio";
// `dica` aparece num balão ao passar o mouse no trecho.
type Celula = { tom: Tom; texto?: string; dica?: string };

// Paleta da marca: concluída em #007891, com o cliente no amarelo #CC851E (pulsando, como o nó de agora
// em "Onde está sua AEP"), com a BR MED em #9BD5E1, data marcada com contorno #7EBFCC.
const TOM_TRECHO: Record<Tom, string> = {
  cliente: "relative z-[1] bg-[#CC851E] text-white animate-pulso-cliente motion-reduce:animate-none",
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
  // O balão vai para o body em posição fixa: a tabela corta o que passa da borda (overflow).
  const [balao, setBalao] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!balao) return;
    const fechar = () => setBalao(null);
    window.addEventListener("scroll", fechar, true);
    return () => window.removeEventListener("scroll", fechar, true);
  }, [balao]);
  return (
    <span
      onMouseEnter={
        celula.dica
          ? (event) => {
              const caixa = event.currentTarget.getBoundingClientRect();
              setBalao({ x: caixa.left + caixa.width / 2, y: caixa.bottom });
            }
          : undefined
      }
      onMouseLeave={celula.dica ? () => setBalao(null) : undefined}
      className={cn(
        "flex h-[2.125rem] min-w-0 items-center justify-center px-2 font-display text-[0.78125rem] font-semibold",
        posicao === "inicio" && "rounded-l-full",
        posicao === "fim" && "rounded-r-full",
        TOM_TRECHO[celula.tom],
      )}
    >
      {celula.tom === "bloqueado" ? <Lock className="h-3.5 w-3.5" strokeWidth={2.6} aria-label="Aguarda as etapas anteriores" /> : null}
      {celula.texto ? <span className="truncate">{celula.texto}</span> : null}
      {/* Leitor de tela: a célula fica dentro do botão da linha, que não pode ter outro foco. */}
      {celula.dica ? <span className="sr-only">. {celula.dica}</span> : null}
      {balao && celula.dica
        ? createPortal(
            <span
              role="tooltip"
              style={{ left: balao.x, top: balao.y + 8 }}
              className="pointer-events-none fixed z-50 w-64 -translate-x-1/2 rounded-lg bg-[#193B4F] px-3 py-2 text-left font-sans text-xs font-normal leading-snug text-white shadow-lg"
            >
              {celula.dica}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}


// Um trecho por etapa, na cor de quem está com ela. É o que mostra, por exemplo, quórum
// batido com a visita ainda sem data: a pendência continua do lado do cliente.
function celulasDaUnidade(unidade: ClienteUnidade): Celula[] {
  const { jornada } = unidade;
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id) ?? null;
  const solicitacao = etapa("solicitacao");
  // Não iniciada fica em cinza. O início programado não existe no Pipefy (lacuna L14).
  if (jornada.situacao === "nao_iniciada") {
    return [{ tom: "previsto", texto: "A iniciar" }, ...Array.from({ length: 4 }, (): Celula => ({ tom: "vazio" }))];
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
    // Sem visita: a segurança ainda pode decidir até o questionário sair; depois disso, é definitivo.
    if (!visita) {
      const questionarioSaiu = !questionario || questionario.status !== "pendente";
      return { tom: "previsto", texto: questionarioSaiu ? "Sem visita" : "A definir" };
    }
    if (pendente("visita"))
      return {
        tom: "cliente",
        texto: "Solicitar data",
        dica: "Se você já enviou opções de data para a visita e ainda não recebeu a confirmação, entre em contato com o seu gestor de conta BR MED.",
      };
    if (visita.status === "concluida") {
      // Concluída com a data marcada ainda no futuro: a visita foi adiantada e a data real não foi
      // lançada. Mostrar a data marcada diria "realizada" num dia que ainda não chegou.
      const data = jornada.visitaEm ?? visita.fim;
      const dataReal = data && new Date(data).getTime() <= Date.now() ? formatDiaMes(data) : null;
      return { tom: "feito", texto: dataReal ? `Realizada ${dataReal}` : "Realizada" };
    }
    if (jornada.visitaEm) return { tom: "marcada", texto: `Agendada ${formatDiaMes(jornada.visitaEm)}` };
    return { tom: "vazio" };
  })();

  const celQuestionario: Celula = (() => {
    if (!questionario) return { tom: "vazio", texto: "Sem questionário" };
    if (pendente("questionario"))
      return {
        tom: "cliente",
        texto: quorum ? `${quorum.percentual}% do quórum` : "Respondendo",
      };
    if (jornada.quorumEm) return { tom: "feito", texto: formatDiaMes(jornada.quorumEm) ?? undefined };
    // Coleta encerrada sem quorum_reached_at: a pesquisa foi fechada antes de bater o mínimo. Não é
    // pendência de ninguém, mas o cliente precisa saber por que não há data de quórum.
    if (questionario.status === "concluida") {
      const fim = formatDiaMes(questionario.fim);
      return {
        tom: "feito",
        texto: fim ?? "Encerrada",
        dica: `A pesquisa foi encerrada${fim ? ` em ${fim}` : ""} antes de atingir o quórum mínimo.`,
      };
    }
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

  // Depois da elaboração vem a entrega da AEP; não há etapa de apresentação.
  const celEntrega: Celula = (() => {
    const entrega = etapa("entrega");
    if (entrega?.status === "concluida") return { tom: "feito", texto: formatDiaMes(entrega.fim) ?? "Entregue" };
    if (elaboracao?.status === "concluida") return { tom: "brmed", texto: "Em entrega" };
    return { tom: elaboracao?.status === "atual" ? "bloqueado" : "vazio" };
  })();

  return [celInicio, celVisita, celQuestionario, celElaboracao, celEntrega];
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

// Sem a etapa de apresentação, a barra tem cinco trechos: sobra largura para o nome da unidade.
const COLUNAS = "grid-cols-[minmax(0,320px)_minmax(0,1fr)_2.75rem] gap-6";
const ETAPAS = "grid grid-cols-5 gap-1";
const COM_CLIENTE = "Depende de você";
// A tabela abre com as primeiras unidades (as que mais pedem atenção vêm antes) e um "ver mais".
const PRIMEIRAS = 3;

function ordenar(unidades: ClienteUnidade[], filtro: Filtro) {
  return unidades
    .filter((unidade) => (filtro === "todas" ? true : filtro === "cliente" ? unidade.jornada.situacao === "aguardando_cliente" : unidade.jornada.situacao === "com_brmed"))
    .sort((a, b) => ORDEM[a.jornada.situacao] - ORDEM[b.jornada.situacao] || tempoParado(b.jornada) - tempoParado(a.jornada) || a.nome.localeCompare(b.nome, "pt-BR"));
}

// A linha abre o detalhe; a lupa no fim faz o mesmo. Ficam lado a lado, e não um dentro do outro,
// porque são dois botões.
function LinhaUnidade({ unidade, onOpen }: { unidade: ClienteUnidade; onOpen: (unidade: ClienteUnidade) => void }) {
  const celulas = celulasDaUnidade(unidade);
  return (
    <li className={cn("group grid items-center px-5 transition-colors hover:bg-muted/40 sm:px-6", COLUNAS)}>
        <button
          type="button"
          onClick={() => onOpen(unidade)}
          className="col-span-2 grid grid-cols-subgrid items-center py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block min-w-0 truncate text-[14px] font-medium text-[#193B4F] dark:text-foreground" title={unidade.nome}>
            {unidade.nome}
          </span>
          <span className={ETAPAS}>
            {celulas.map((celula, index) => (
              <Trecho key={index} celula={celula} posicao={index === 0 ? "inicio" : index === celulas.length - 1 ? "fim" : "meio"} />
            ))}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onOpen(unidade)}
          title="Ver detalhes da avaliação"
          aria-label={`Ver detalhes de ${unidade.nome}`}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-primary transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:border-primary group-hover:bg-primary/10"
        >
          <Search className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.2} />
        </button>
    </li>
  );
}

export const LEGENDA = [
  [COM_CLIENTE, "bg-[#CC851E]"],
  ["Com a BR MED", "bg-[#9BD5E1]"],
  ["Data marcada", "bg-card shadow-[inset_0_0_0_1.5px_#7EBFCC]"],
  ["Concluída", "bg-[#007891]"],
  ["Aguardando etapas anteriores", "bg-[#F3F3F3] shadow-[inset_0_0_0_1px_#DFE0E2]"],
] as const;

// Legenda recolhida numa pílula, como o botão do guia: abre ao passar o mouse (ou no foco, ou
// num toque no celular), sem ocupar a linha dos filtros o tempo todo.
function Legenda() {
  const [aberta, setAberta] = useState(false);
  const rotulo = (
    <>
      <span className="flex" aria-hidden="true">
        {LEGENDA.slice(0, 4).map(([nome, cor]) => (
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
          {LEGENDA.map(([nome, cor]) => (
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

// Matriz de trilhas do cliente: uma linha por unidade, uma coluna por etapa, com as trilhas
// paralelas (visita e questionário) lado a lado.
export function ClienteMatrizTrilhas({
  unidades,
  busca,
  onOpen,
}: {
  unidades: ClienteUnidade[];
  // Campo de busca da página, posto na linha dos filtros.
  busca?: React.ReactNode;
  onOpen: (unidade: ClienteUnidade) => void;
}) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [todas, setTodas] = useState(false);
  const contagem = {
    todas: unidades.length,
    cliente: unidades.filter((unidade) => unidade.jornada.situacao === "aguardando_cliente").length,
    brmed: unidades.filter((unidade) => unidade.jornada.situacao === "com_brmed").length,
  };
  const linhas = useMemo(() => ordenar(unidades, filtro), [unidades, filtro]);
  const visiveis = todas ? linhas : linhas.slice(0, PRIMEIRAS);

  return (
    <section data-tour="matriz" className="flex flex-col gap-3" aria-label="Suas avaliações, etapa por etapa">
      <h2 className="text-[17px] font-medium leading-tight tracking-[-0.01em] text-[#193B4F] dark:text-foreground">Suas avaliações, etapa por etapa</h2>
      {/* Busca, filtros e legenda numa linha só, fora do cartão: dentro dele fica apenas a tabela. */}
      <div data-tour="matriz-filtros" className="flex flex-wrap items-center gap-3">
        {busca}
        <div className="ml-auto flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar unidades">
          {(
            [
              ["todas", "Todas"],
              ["cliente", COM_CLIENTE],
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
        <Legenda />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <div className="min-w-[64rem]">
            <div className={cn("grid border-b border-border px-5 py-3 text-[13px] text-[#767A7B] dark:text-muted-foreground sm:px-6", COLUNAS)}>
              <span>Unidade</span>
              <span className={cn(ETAPAS, "text-center")}>
                {["Início", "Visitas", "Questionário", "Elaboração", "AEP entregue"].map((coluna) => (
                  <span key={coluna}>{coluna}</span>
                ))}
              </span>
              <span />
            </div>
            {linhas.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-muted-foreground">Nenhuma unidade neste filtro.</p>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {visiveis.map((unidade) => (
                    <LinhaUnidade key={unidade.id} unidade={unidade} onOpen={onOpen} />
                  ))}
                </ul>
                {linhas.length > PRIMEIRAS ? (
                  // Link de texto, centralizado, sem cara de botão.
                  <div className="border-t border-border py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setTodas((atual) => !atual)}
                      aria-expanded={todas}
                      className="text-[13px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {todas ? "Ver menos" : `Ver mais (${linhas.length - PRIMEIRAS})`}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
