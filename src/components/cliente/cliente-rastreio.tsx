"use client";

import { useEffect, useMemo, useState } from "react";

import { Check, Lock, LockOpen, X } from "lucide-react";

import { segmentosDaJornada } from "@/src/components/cliente/cliente-jornada-ui";
import { Button } from "@/src/components/ui/button";
import { eventosDaJornada, formatDiaMes } from "@/src/core/services/cliente-jornada.service";
import { cn } from "@/src/lib/utils";
import type {
  ClienteAtividadeTipo,
  ClienteVisita,
  ClienteEvento,
  ClienteJornada,
  ClienteJornadaEtapa,
  ClienteResponsavel,
  ClienteUnidade,
} from "@/src/types/cliente";

const DIA = 86_400_000;
const COR: Record<ClienteResponsavel, string> = {
  brmed: "#007891",
  cliente: "#CC851E",
};
const COR_TEXTO: Record<ClienteResponsavel, string> = {
  brmed: "#007891",
  cliente: "#A05E1E",
};
const CINZA = "#BFC3C6";

type Estado = "feito" | "agora" | "bloqueado" | "pendente";

const ESTADO: Record<ClienteJornadaEtapa["status"], Estado> = {
  concluida: "feito",
  atual: "agora",
  pendente: "pendente",
};

function dias(inicio: string | null, fim: string | null) {
  if (!inicio || !fim) return null;
  return Math.max(1, Math.round((new Date(fim).getTime() - new Date(inicio).getTime()) / DIA));
}

type No = {
  // Etapa, "entrega", ou `visita-N` para as visitas além da primeira.
  id: string;
  titulo: string;
  sub: string;
  estado: Estado | "entregue";
  responsavel: ClienteResponsavel;
  // Atividade do cliente que este nó representa (a visita em aberto, o questionário, a apresentação).
  tipo?: ClienteAtividadeTipo;
  // Etapa do cliente em aberto: o nó vira um cadeado fechado que ele abre para agir.
  acao?: ClienteAtividadeTipo;
  x: number;
  y: number;
  rotuloAcima?: boolean;
};

// Distância entre os nós da sequência depois das trilhas (elaboração, visitas extras, apresentação, entrega).
const PASSO = 210;
const X_ELABORACAO = 620;

function subDaVisita(visita: ClienteVisita) {
  switch (visita.status) {
    case "realizada":
      return visita.data ? `realizada ${formatDiaMes(visita.data)}` : "realizada";
    case "marcada":
      return `marcada para ${formatDiaMes(visita.data)}`;
    case "aguardando_cliente":
      return "escolha a data";
    default:
      // A visita nasce com datas: sem nenhuma em aberto, as sugeridas venceram.
      return visita.vencidas
        ? `datas venceram ${formatDiaMes(visita.vencidas.em)} · a BR MED vai sugerir novas`
        : "a BR MED vai sugerir novas datas";
  }
}

// Monta os nós do rastreio. Visita e questionário correm em paralelo (duas trilhas);
// a elaboração só começa quando as duas terminam. Serviço sem uma delas vira linha reta.
// Visitas pedidas depois pela segurança entram na sequência, entre a elaboração e a apresentação.
function nosDoRastreio(unidade: ClienteUnidade): No[] {
  const { jornada } = unidade;
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id) ?? null;
  const solicitacao = etapa("solicitacao");
  const visita = etapa("visita");
  const questionario = etapa("questionario");
  const elaboracao = etapa("elaboracao");
  const apresentacao = etapa("apresentacao");
  const paralelo = Boolean(visita && questionario);
  const quorum = unidade.pesquisaEmColeta?.quorum ?? null;
  const faltam = quorum ? Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas) : null;
  const trilhasAbertas = [visita, questionario].some((item) => item && item.status !== "concluida");

  const nos: No[] = [];
  nos.push({
    id: "solicitacao",
    titulo: "Solicitação",
    sub: solicitacao?.inicio ? `${formatDiaMes(solicitacao.inicio)} · BR MED` : "BR MED",
    estado: solicitacao ? ESTADO[solicitacao.status] : "feito",
    responsavel: "brmed",
    x: 70,
    y: 180,
  });
  const visitas = jornada.visitas ?? [];
  const [primeira, ...extras] = visitas;
  if (visita && primeira) {
    // Com a lista de visitas, a primeira é lida dela: a etapa volta a "atual" quando a segurança pede outra.
    nos.push({
      id: "visita",
      titulo: "Visita técnica",
      sub: subDaVisita(primeira),
      estado: primeira.status === "realizada" ? "feito" : ESTADO[visita.status],
      // Datas vencidas: a vez é da BR MED, que sugere outras.
      responsavel: primeira.status === "a_agendar" ? "brmed" : "cliente",
      tipo: "visita",
      x: 340,
      y: paralelo ? 100 : 180,
      rotuloAcima: paralelo,
    });
  } else if (visita) {
    const estado = ESTADO[visita.status];
    nos.push({
      id: "visita",
      titulo: "Visita técnica",
      tipo: "visita",
      sub:
        estado === "feito"
          ? jornada.visitaEm
            ? `realizada ${formatDiaMes(jornada.visitaEm)}`
            : "realizada"
          : jornada.visitaEm
            ? `marcada para ${formatDiaMes(jornada.visitaEm)}`
            : estado === "agora"
              ? "agende a data"
              : "a agendar",
      estado,
      responsavel: "cliente",
      x: 340,
      y: paralelo ? 100 : 180,
      rotuloAcima: paralelo,
    });
  }
  if (questionario) {
    const estado = ESTADO[questionario.status];
    nos.push({
      id: "questionario",
      titulo: "Questionário",
      sub:
        estado === "agora"
          ? faltam !== null
            ? `${quorum?.percentual ?? 0}% · faltam ${faltam} ${faltam === 1 ? "resposta" : "respostas"}`
            : "sua equipe está respondendo"
          : estado === "feito"
            ? jornada.quorumEm
              ? `quórum em ${dias(questionario.inicio, jornada.quorumEm)} dias · ${formatDiaMes(jornada.quorumEm)}`
              : "concluído"
            : "enviado um dia antes da visita",
      estado,
      responsavel: "cliente",
      tipo: "questionario",
      x: 340,
      y: paralelo ? 260 : 180,
    });
  }
  if (elaboracao) {
    const estado: Estado = elaboracao.status === "pendente" && trilhasAbertas ? "bloqueado" : ESTADO[elaboracao.status];
    nos.push({
      id: "elaboracao",
      titulo: "Elaboração da AEP",
      sub:
        estado === "agora"
          ? jornada.entrega.tipo === "prevista"
            ? `entrega prevista ${formatDiaMes(jornada.entrega.data)}`
            : "em andamento"
          : estado === "feito"
            ? elaboracao.fim
              ? `concluída ${formatDiaMes(elaboracao.fim)}`
              : "concluída"
            : questionario
              ? "começa quando o quórum bater"
              : "começa após a visita",
      estado,
      responsavel: "brmed",
      x: X_ELABORACAO,
      y: 180,
    });
  }
  // Cada visita a mais é um nó da sequência; a que está em aberto é a etapa de agora.
  let x = X_ELABORACAO;
  for (const extra of extras) {
    x += PASSO;
    nos.push({
      id: `visita-${extra.numero}`,
      titulo: `Visita técnica ${extra.numero}`,
      sub: subDaVisita(extra),
      estado: extra.status === "realizada" ? "feito" : "agora",
      responsavel: "cliente",
      tipo: "visita",
      x,
      y: 180,
    });
  }
  if (apresentacao) {
    const estado = ESTADO[apresentacao.status];
    nos.push({
      id: "apresentacao",
      titulo: "Apresentação",
      sub:
        estado === "feito"
          ? "realizada"
          : jornada.apresentacaoEm
            ? `marcada para ${formatDiaMes(jornada.apresentacaoEm)}`
            : jornada.apresentacao?.vencidas
              ? `datas venceram ${formatDiaMes(jornada.apresentacao.vencidas.em)} · a BR MED vai sugerir novas`
            : estado === "agora"
              ? "agende a data"
              : "você escolhe a data",
      estado,
      responsavel: "cliente",
      tipo: "apresentacao",
      x: (x += PASSO),
      y: 180,
    });
  }
  const entregue = jornada.entrega.tipo === "entregue";
  nos.push({
    id: "entrega",
    titulo: "AEP entregue",
    sub: entregue ? (jornada.entrega.data ? `entregue ${formatDiaMes(jornada.entrega.data)}` : "entregue") : "na apresentação",
    estado: entregue ? "entregue" : "pendente",
    responsavel: "brmed",
    x: x + PASSO,
    y: 180,
  });
  const abertas = new Set(jornada.atividades.map((atividade) => atividade.tipo));
  return nos.map((no) => (no.estado === "agora" && no.tipo && abertas.has(no.tipo) ? { ...no, acao: no.tipo } : no));
}

function feito(no: No | undefined) {
  return no?.estado === "feito" || no?.estado === "entregue";
}

function alcancado(no: No | undefined) {
  return feito(no) || no?.estado === "agora";
}

// Trecho entre dois nós: cheio na cor de quem fez a etapa de origem quando a de destino já
// foi alcançada; tracejado cinza quando ainda não.
function Trecho({ de, para }: { de: No; para: No }) {
  const cheio = feito(de) && (alcancado(para) || para.estado === "bloqueado");
  const d =
    de.y === para.y
      ? `M${de.x} ${de.y} L ${para.x} ${para.y}`
      : `M${de.x} ${de.y} C ${de.x + 120} ${de.y}, ${para.x - 130} ${para.y}, ${para.x} ${para.y}`;
  return (
    <path
      d={d}
      fill="none"
      strokeWidth={4}
      stroke={cheio ? COR[de.responsavel] : CINZA}
      strokeDasharray={cheio ? undefined : "8 7"}
    />
  );
}

// Cadeado desenhado aqui (e não o ícone pronto) para a alça poder subir e girar ao abrir.
function Cadeado({ cor, abrindo }: { cor: string; abrindo: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke={cor}
      strokeWidth={2.4}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path
        d="M8 11V7a4 4 0 0 1 8 0v4"
        className={cn(abrindo && "animate-cadeado-abre motion-reduce:animate-none")}
        style={{ transformBox: "fill-box", transformOrigin: "100% 100%" }}
      />
    </svg>
  );
}

const ROTULO_ACAO: Record<ClienteAtividadeTipo, string> = {
  visita: "Agendar a visita técnica",
  questionario: "Ver os participantes que ainda não responderam",
  apresentacao: "Agendar a apresentação",
};

function Marcador({ no, abrindo, onAgir }: { no: No; abrindo: boolean; onAgir: (no: No) => void }) {
  const agora = no.estado === "agora";
  const tamanho = agora ? 44 : no.id === "entrega" ? 26 : 40;
  const cor = COR[no.responsavel];
  const estilo: React.CSSProperties = {
    left: no.x - tamanho / 2,
    top: no.y - tamanho / 2,
    width: tamanho,
    height: tamanho,
  };
  if (no.id === "entrega") {
    return (
      <span
        className="absolute rotate-45 rounded-[5px]"
        style={{
          ...estilo,
          background: no.estado === "entregue" ? "#2CAD6E" : "#fff",
          border: no.estado === "entregue" ? undefined : "3px solid hsl(var(--foreground))",
        }}
      />
    );
  }
  return (
    <>
      {/* A etapa de agora pulsa, na cor de quem está com ela. */}
      {agora ? (
        <span
          aria-hidden="true"
          className="absolute animate-ping rounded-full opacity-40 [animation-duration:1.8s] motion-reduce:animate-none"
          style={{ ...estilo, background: cor }}
        />
      ) : null}
      {no.acao ? (
        <button
          type="button"
          onClick={() => onAgir(no)}
          aria-label={ROTULO_ACAO[no.acao]}
          title={ROTULO_ACAO[no.acao]}
          className={cn(
            "absolute flex cursor-pointer items-center justify-center rounded-full bg-card transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            abrindo && "animate-estouro motion-reduce:animate-none",
          )}
          style={{
            ...estilo,
            border: `3px solid ${cor}`,
            boxShadow: `0 0 0 8px ${no.responsavel === "cliente" ? "rgba(204,133,30,0.18)" : "rgba(0,120,145,0.18)"}`,
          }}
        >
          <Cadeado cor={cor} abrindo={abrindo} />
        </button>
      ) : (
        <span
          className="absolute flex items-center justify-center rounded-full"
          style={{
            ...estilo,
            background: no.estado === "feito" ? cor : no.estado === "bloqueado" ? "#F3F3F3" : "#fff",
            border: no.estado === "feito" ? undefined : agora ? `3px solid ${cor}` : `2px solid ${CINZA}`,
            boxShadow: agora
              ? `0 0 0 8px ${no.responsavel === "cliente" ? "rgba(204,133,30,0.18)" : "rgba(0,120,145,0.18)"}`
              : undefined,
          }}
        >
          {no.estado === "feito" ? <Check className="h-5 w-5 text-white" strokeWidth={3} /> : null}
          {no.estado === "bloqueado" ? <Lock className="h-[1.125rem] w-[1.125rem] text-muted-foreground" /> : null}
          {agora ? <LockOpen className="h-[1.125rem] w-[1.125rem]" style={{ color: cor }} /> : null}
        </span>
      )}
    </>
  );
}

// Trilhas, nós e rótulos do rastreio.
function DesenhoRastreio({
  nos,
  abrindo = null,
  onAgir = () => undefined,
}: {
  nos: No[];
  abrindo?: string | null;
  onAgir?: (no: No) => void;
}) {
  const porId = (id: No["id"]) => nos.find((no) => no.id === id);
  const sol = porId("solicitacao") as No;
  const fim = porId("entrega") as No;
  const trilhas = [porId("visita"), porId("questionario")].filter((no): no is No => Boolean(no));
  const elab = porId("elaboracao");
  const extras = nos.filter((no) => no.id.startsWith("visita-"));
  const apres = porId("apresentacao");
  const sequencia = [elab, ...extras, apres, fim].filter((no): no is No => Boolean(no));
  // Visitas extras alargam o desenho; a rolagem horizontal já existe para telas estreitas.
  const largura = Math.max(1120, fim.x + 80);
  const trechos: Array<[No, No]> = [
    ...trilhas.map((no): [No, No] => [sol, no]),
    ...trilhas.map((no): [No, No] => [no, sequencia[0]]),
    ...sequencia.slice(1).map((no, index): [No, No] => [sequencia[index], no]),
  ];
  if (trilhas.length === 0) trechos.unshift([sol, sequencia[0]]);

  return (
    <div className="overflow-x-auto">
      <div
        className="relative mx-auto h-[360px]"
        style={{ width: largura }}
        role="img"
        aria-label={nos.map((no) => `${no.titulo}: ${no.sub}`).join("; ")}
      >
        <svg width={largura} height="360" viewBox={`0 0 ${largura} 360`} className="absolute inset-0" aria-hidden="true">
          {trechos.map(([de, para]) => (
            <Trecho key={`${de.id}-${para.id}`} de={de} para={para} />
          ))}
        </svg>
        {nos.map((no) => {
          const agora = no.estado === "agora";
          const tamanho = agora ? 44 : no.id === "entrega" ? 26 : 40;
          return (
            <div key={no.id}>
              <Marcador no={no} abrindo={abrindo === no.id} onAgir={onAgir} />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[190px] -translate-x-1/2 text-center"
                style={{
                  left: no.x,
                  top: no.rotuloAcima ? no.y - tamanho / 2 - 50 : no.y + tamanho / 2 + 10,
                }}
              >
                <p
                  className={cn("font-display text-sm", agora ? "font-bold" : "font-semibold")}
                  style={agora ? { color: COR_TEXTO[no.responsavel] } : undefined}
                >
                  {agora ? `${no.titulo} · agora` : no.titulo}
                </p>
                <p
                  className={cn("text-xs", !agora && "text-muted-foreground")}
                  style={agora ? { color: COR_TEXTO[no.responsavel] } : undefined}
                >
                  {no.sub}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LegendaRastreio() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full bg-primary" />
        Etapa da BR MED
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full bg-aviso" />
        Etapa sua
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Lock className="h-3 w-3" />
        Depende das etapas anteriores
      </span>
    </div>
  );
}

// "Onde está sua AEP": rastreio com as duas trilhas paralelas (visita e questionário) que
// se juntam na elaboração. Substitui o Gantt na visão do cliente.
export function RastreioAep({
  unidade,
  onDetalhes,
  onAgir,
}: {
  unidade: ClienteUnidade;
  onDetalhes: () => void;
  onAgir: (tipo: ClienteAtividadeTipo) => void;
}) {
  const [abrindo, setAbrindo] = useState<string | null>(null);
  // O cadeado abre (devagar, para o cliente ver) e, em seguida, a ação da etapa (escolher a data ou ver os participantes).
  const agir = (no: No) => {
    if (!no.acao) return;
    const tipo = no.acao;
    setAbrindo(no.id);
    window.setTimeout(() => {
      setAbrindo(null);
      onAgir(tipo);
    }, 900);
  };
  const nos = useMemo(() => nosDoRastreio(unidade), [unidade]);
  const paralelo = nos.some((no) => no.rotuloAcima);

  return (
    <section
      className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
      aria-labelledby="rastreio-titulo"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="rastreio-titulo" className="font-display text-lg font-semibold">
            Onde está sua AEP
          </h3>
          {paralelo ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Visita e questionário acontecem ao mesmo tempo. A elaboração começa quando os dois terminarem.
            </p>
          ) : null}
        </div>
        <Button variant="outline" size="sm" onClick={onDetalhes}>
          Ver detalhes
        </Button>
      </div>
      <DesenhoRastreio nos={nos} abrindo={abrindo} onAgir={agir} />
      <LegendaRastreio />
    </section>
  );
}

// Texto de apoio de cada evento: a data quando existe, o detalhe, ou o aviso de que a data
// ainda não é registrada (a lacuna fica anotada em docs/painel-cliente-lacunas-de-dados.md).
function descricaoDoEvento(evento: ClienteEvento) {
  const partes = [evento.data ? formatDiaMes(evento.data) : null, evento.detalhe].filter(Boolean);
  if (partes.length > 0) return partes.join(" · ");
  if (evento.estado === "agora") return "agora";
  if (evento.fonte === "sem_registro" && evento.estado === "feito") return "data ainda não registrada";
  return "";
}

function tempoPorResponsavel(jornada: ClienteJornada) {
  const agora = Date.now();
  const total = { brmed: 0, cliente: 0 };
  for (const segmento of segmentosDaJornada(jornada, agora)) {
    total[segmento.responsavel] += Math.max(0, Math.round((segmento.fim - segmento.inicio) / DIA));
  }
  return total;
}

export function ComQuemEstaModal({
  unidade,
  aberto,
  onClose,
}: {
  unidade: ClienteUnidade;
  aberto: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!aberto) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Esc fecha só este modal, não o detalhe da unidade que está por baixo.
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [aberto, onClose]);

  if (!aberto) return null;
  const eventos = eventosDaJornada(unidade.jornada);
  const tempo = tempoPorResponsavel(unidade.jornada);
  const total = tempo.brmed + tempo.cliente;
  const circunferencia = 2 * Math.PI * 48;
  const fatiaBrmed = total > 0 ? (tempo.brmed / total) * circunferencia : 0;

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-foreground/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="com-quem-titulo"
        className="max-h-[90vh] w-full max-w-4xl animate-dialog-in overflow-y-auto rounded-2xl bg-card shadow-xl motion-reduce:animate-none"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start gap-3 border-b border-border px-7 pb-4 pt-5">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">AEP · {unidade.nome}</p>
            <h2 id="com-quem-titulo" className="font-display text-xl font-semibold">
              Com quem está cada etapa
            </h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>
        <div className="flex flex-wrap items-start gap-6 px-7 py-6">
          <div className="min-w-0 flex-[999_1_30rem]">
            <div className="grid grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)] gap-x-3 pb-3 font-display text-[0.9375rem] font-semibold">
              <span className="text-right text-critico">Você</span>
              <span />
              <span className="text-primary">BR MED</span>
            </div>
            <ol>
              {eventos.map((passo) => {
                const cliente = passo.responsavel === "cliente";
                const caixa = (
                  <div
                    className={cn(
                      "rounded-xl px-4 py-2.5",
                      cliente && "text-right",
                      passo.estado === "agora"
                        ? cliente
                          ? "border-2 border-aviso bg-aviso/15"
                          : "border-2 border-primary bg-primary/10"
                        : passo.estado === "feito"
                          ? "border border-border"
                          : "border border-dashed border-border opacity-70",
                    )}
                  >
                    <p className="font-display text-sm font-semibold">{passo.titulo}</p>
                    <p
                      className={cn(
                        "text-xs text-muted-foreground",
                        passo.fonte === "sem_registro" && !passo.detalhe && "italic",
                      )}
                    >
                      {descricaoDoEvento(passo)}
                    </p>
                  </div>
                );
                return (
                  <li key={passo.id} className="grid grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)] items-center gap-x-3">
                    {cliente ? caixa : <span />}
                    <span className="flex h-16 flex-col items-center" aria-hidden="true">
                      <span className="w-0.5 flex-1 bg-border" />
                      <span
                        className="h-4 w-4 rounded-full"
                        style={{
                          background: passo.estado === "feito" ? COR[passo.responsavel] : "#fff",
                          border:
                            passo.estado === "feito"
                              ? undefined
                              : passo.estado === "agora"
                                ? `4px solid ${COR[passo.responsavel]}`
                                : `2px solid ${CINZA}`,
                        }}
                      />
                      <span className="w-0.5 flex-1 bg-border" />
                    </span>
                    {cliente ? <span /> : caixa}
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="flex flex-[1_1_15rem] flex-col items-center gap-3.5 rounded-2xl border border-border p-5 text-center">
            <p className="font-display font-semibold">Tempo até aqui</p>
            <svg
              width="160"
              height="160"
              viewBox="0 0 120 120"
              role="img"
              aria-label={`${total} dias: ${tempo.cliente} com você, ${tempo.brmed} com a BR MED`}
            >
              <circle cx="60" cy="60" r="48" fill="none" stroke="#DFE0E2" strokeWidth="16" />
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke={COR.brmed}
                strokeWidth="16"
                strokeDasharray={`${fatiaBrmed} ${circunferencia}`}
                transform="rotate(-90 60 60)"
              />
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke={COR.cliente}
                strokeWidth="16"
                strokeDasharray={`${circunferencia - fatiaBrmed} ${circunferencia}`}
                strokeDashoffset={-fatiaBrmed}
                transform="rotate(-90 60 60)"
                opacity={total > 0 ? 1 : 0}
              />
              <text x="60" y="58" textAnchor="middle" className="fill-foreground font-display" fontSize="24" fontWeight="600">
                {total}
              </text>
              <text x="60" y="76" textAnchor="middle" fill="#767A7B" fontSize="11">
                dias
              </text>
            </svg>
            <div className="space-y-1 text-sm">
              <p>
                <strong className="font-display text-critico">{tempo.cliente} dias</strong> aguardando você
              </p>
              <p>
                <strong className="font-display text-primary">{tempo.brmed} dias</strong> com a BR MED
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
