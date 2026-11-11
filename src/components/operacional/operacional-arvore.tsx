"use client";

import { Check, Minus } from "lucide-react";

import { dataHora } from "@/src/components/operacional/formato";
import { formatDiaMes } from "@/src/core/services/cliente-jornada.service";
import { cn } from "@/src/lib/utils";
import type { ClienteAgendamento, ClienteJornadaEtapa, ClienteUnidade, OperacionalQuestionario } from "@/src/types/cliente";

// Árvore da demanda no operacional: as etapas como no painel COPSOQ (etapa → sub-etapas, dias em cada
// uma) e o desenho do "Onde está sua AEP" (cor de quem age, ✓ no que terminou, anel no que é agora).

type Quem = "brmed" | "psicologia" | "cliente" | "auto";
type Estado = "feito" | "agora" | "pendente" | "na";

type No = {
  id: string;
  titulo: string;
  quem: Quem;
  estado: Estado;
  // Com mais de uma visita, o título fica "Visita 2" e o passo vem embaixo, menor ("Data marcada").
  passo?: string | null;
  detalhe?: string | null;
  dias?: number | null;
  filhos?: No[];
  // Ramos paralelos que se juntam na etapa seguinte (visita e questionário → AEP).
  ramos?: No[];
};

const COR: Record<Quem, string> = { brmed: "#007891", psicologia: "#6B5CA5", cliente: "#CC851E", auto: "#6F8592" };
const QUEM_TEXTO: Record<Quem, string> = { brmed: "ST", psicologia: "Psicologia", cliente: "Cliente", auto: "Automático" };
const DIA = 86_400_000;

function dias(inicio: string | null | undefined, fim: string | null | undefined) {
  if (!inicio) return null;
  const fimMs = fim ? new Date(fim).getTime() : Date.now();
  return Math.max(0, Math.round((fimMs - new Date(inicio).getTime()) / DIA));
}

const ORDEM_Q: OperacionalQuestionario[] = ["agendado", "em_coleta", "em_analise", "finalizado"];

// Sub-etapas de um agendamento (visita ou apresentação): BR MED sugere → cliente escolhe → marcada → realizada.
function passosDoAgendamento(agendamento: ClienteAgendamento | null, ativo: boolean, prefixo: string): No[] {
  const status = agendamento?.status ?? "a_agendar";
  const ordem = ["a_agendar", "aguardando_cliente", "marcada", "realizada"] as const;
  const posicao = ordem.indexOf(status);
  const estado = (indice: number): Estado =>
    indice < posicao || status === "realizada" ? "feito" : indice === posicao && ativo ? "agora" : "pendente";
  return [
    {
      id: `${prefixo}-sugere`,
      titulo: "BR MED sugere datas",
      quem: "brmed",
      estado: estado(0),
      detalhe: null,
    },
    {
      id: `${prefixo}-escolhe`,
      titulo: "Cliente escolhe a data",
      quem: "cliente",
      estado: estado(1),
      detalhe: status === "aguardando_cliente" ? (agendamento?.opcoes ?? []).map(dataHora).join(" · ") : null,
    },
    {
      id: `${prefixo}-marcada`,
      titulo: "Data marcada",
      quem: "brmed",
      estado: estado(2),
      detalhe: agendamento?.data && status !== "realizada" ? dataHora(agendamento.data) : null,
    },
    {
      id: `${prefixo}-realizada`,
      titulo: "Realizada",
      quem: "brmed",
      estado: status === "realizada" ? "feito" : "pendente",
      detalhe: status === "realizada" && agendamento?.data ? dataHora(agendamento.data) : null,
    },
  ];
}

function arvoreDaUnidade(unidade: ClienteUnidade): No[] {
  const { jornada } = unidade;
  const fase = jornada.fase ?? "com_cliente";
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id) ?? null;
  const visitas = jornada.visitas ?? [];
  const questionario = jornada.questionario ?? null;
  const apresentacao = jornada.apresentacao ?? null;
  const concluida = fase === "concluida";
  const posQ = questionario ? ORDEM_Q.indexOf(questionario) : -1;
  const pesquisa = unidade.servicos[0]?.pesquisa ?? unidade.pesquisaEmColeta ?? null;
  const quorum = pesquisa?.quorum ?? null;
  // AEP pronta: a ST anexou a AEP depois dos dois relatórios (uma visita nova reabre a elaboração).
  const aepPronta =
    Boolean(jornada.aepProntaEm) &&
    jornada.elaboracao !== "aep" &&
    (fase === "apresentacao" || concluida || (fase === "com_cliente" && apresentacao?.status === "aguardando_cliente"));
  const relatorioQEm = jornada.relatorioQuestionarioEm ?? null;

  // 1. Solicitação aprovada pelo suporte (sem fase própria: ele só abre a demanda).
  const solicitacao = etapa("solicitacao");
  const nos: No[] = [
    {
      id: "solicitacao",
      titulo: "Solicitação aprovada",
      quem: "brmed",
      estado: "feito",
      detalhe: [
        solicitacao?.inicio ? formatDiaMes(solicitacao.inicio) : null,
        jornada.inicioPrevistoEm ? `Início ${formatDiaMes(jornada.inicioPrevistoEm)}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    },
  ];

  // 2. Triagem ST: a segurança decide se há visita.
  nos.push({
    id: "triagem",
    titulo: "Triagem ST",
    quem: "brmed",
    estado: fase === "triagem_st" ? "agora" : "feito",
    detalhe: fase === "triagem_st" ? null : visitas.length ? null : "Sem visita técnica",
  });

  // 3. Dois ramos em paralelo, cada um termina num relatório; a ST junta os dois na AEP.
  const estadoDoRamo = (filhos: No[]): Estado =>
    filhos.some((filho) => filho.estado === "agora") ? "agora" : filhos.every((filho) => filho.estado === "feito") ? "feito" : "pendente";

  let ramoVisita: No;
  if (visitas.length === 0) {
    ramoVisita = {
      id: "visita",
      titulo: "Visita técnica",
      quem: "brmed",
      estado: fase === "triagem_st" ? "pendente" : "na",
      detalhe: fase === "triagem_st" ? "A definir" : "Sem visita",
    };
  } else {
    const aberta = visitas.find((visita) => visita.status !== "realizada");
    const etapaVisita = etapa("visita");
    const passos = visitas.flatMap((visita): No[] => {
      if (visita.status === "realizada" && visita !== aberta) {
        return [
          {
            id: `visita-${visita.numero}`,
            titulo: visitas.length > 1 ? `Visita ${visita.numero}` : "Realizada",
            passo: visitas.length > 1 ? "Realizada" : null,
            quem: "brmed",
            estado: "feito",
            detalhe: visita.data ? dataHora(visita.data) : null,
          },
        ];
      }
      return passosDoAgendamento(visita, true, `visita-${visita.numero}`).map((no) => ({
        ...no,
        titulo: visitas.length > 1 ? `Visita ${visita.numero}` : no.titulo,
        passo: visitas.length > 1 ? no.titulo : null,
      }));
    });
    // O relatório da visita é da ST, depois da última visita realizada: ela anexa o arquivo.
    const relatorioEm = jornada.relatorioVisitaEm ?? null;
    const relatorioFeito = Boolean(relatorioEm) && jornada.elaboracao !== "relatorio_visita";
    passos.push({
      id: "relatorio-visita",
      titulo: "Relatório da visita",
      quem: "brmed",
      estado: aberta ? "pendente" : relatorioFeito ? "feito" : "agora",
      // Com uma visita nova em aberto, o relatório anexado é o antigo: vem outro depois dela.
      detalhe: aberta && relatorioEm ? "Novo, depois da visita" : relatorioFeito && relatorioEm ? `Anexado ${formatDiaMes(relatorioEm)}` : null,
    });
    ramoVisita = {
      id: "visita",
      titulo: visitas.length > 1 ? `Visitas (${visitas.filter((v) => v.status === "realizada").length}/${visitas.length})` : "Visita técnica",
      quem: aberta?.status === "aguardando_cliente" ? "cliente" : "brmed",
      estado: estadoDoRamo(passos),
      dias: dias(etapaVisita?.inicio, etapaVisita?.fim),
      filhos: passos,
    };
  }

  // Com o relatório anexado pela psicologia, o ramo do questionário terminou.
  const estadoQ = (indice: number): Estado =>
    relatorioQEm || indice < posQ || questionario === "finalizado" ? "feito" : indice === posQ ? "agora" : "pendente";
  const etapaQ = etapa("questionario");
  const passosQ: No[] = [
    {
      id: "q-agendado",
      titulo: "Agendado",
      quem: "auto",
      estado: estadoQ(0),
      detalhe: jornada.questionarioPrevistoEm
        ? dataHora(jornada.questionarioPrevistoEm)
        : pesquisa?.inicioColeta
          ? formatDiaMes(pesquisa.inicioColeta)
          : null,
    },
    {
      id: "q-coleta",
      titulo: "Em coleta",
      quem: "cliente",
      estado: estadoQ(1),
      detalhe: quorum ? `${quorum.percentual}% · ${quorum.respostasConsideradas}/${quorum.respostasNecessarias}` : null,
    },
    { id: "q-analise", titulo: "Em análise", quem: "psicologia", estado: estadoQ(2) },
    {
      id: "q-relatorio",
      titulo: "Relatório do questionário",
      quem: "psicologia",
      estado: relatorioQEm ? "feito" : "pendente",
      detalhe: relatorioQEm ? `Anexado ${formatDiaMes(relatorioQEm)}` : null,
    },
  ];
  const ramoQuestionario: No =
    questionario === "arquivado"
      ? { id: "questionario", titulo: "Questionário (COPSOQ)", quem: "auto", estado: "na", detalhe: "Arquivado" }
      : questionario || pesquisa
      ? {
          id: "questionario",
          titulo: "Questionário (COPSOQ)",
          quem: questionario === "em_coleta" ? "cliente" : questionario === "em_analise" ? "psicologia" : "auto",
          estado: estadoDoRamo(passosQ),
          dias: dias(etapaQ?.inicio, etapaQ?.fim),
          filhos: passosQ,
        }
      : { id: "questionario", titulo: "Questionário (COPSOQ)", quem: "auto", estado: "na", detalhe: "Sem questionário" };

  // Sem visita (decidido na triagem): só o ramo do questionário, no eixo, sem o da visita.
  {
    const ramos = fase !== "triagem_st" && visitas.length === 0 ? [ramoQuestionario] : [ramoVisita, ramoQuestionario];
    nos.push({
      id: "paralelo",
      titulo: "Visita e questionário",
      quem: ramos.find((ramo) => ramo.estado === "agora")?.quem ?? "brmed",
      estado: ramos.some((ramo) => ramo.estado === "agora")
        ? "agora"
        : ramos.every((ramo) => ramo.estado === "feito" || ramo.estado === "na")
          ? "feito"
          : "pendente",
      ramos,
    });
  }

  // 4. Elaboração da AEP: a ST junta o relatório da visita e o do questionário.
  const etapaElab = etapa("elaboracao");
  nos.push({
    id: "elaboracao",
    titulo: "Elaboração da AEP",
    quem: "brmed",
    estado: jornada.elaboracao === "aep" ? "agora" : aepPronta ? "feito" : "pendente",
    dias: jornada.elaboracao === "aep" || aepPronta ? dias(etapaElab?.inicio, etapaElab?.fim) : null,
    detalhe: aepPronta
      ? `AEP pronta ${formatDiaMes(jornada.aepProntaEm!)}`
      : [
          visitas.length ? "Relatório da visita + questionário" : "Relatório do questionário",
          jornada.entrega.tipo === "prevista" ? jornada.entrega.label : null,
        ]
          .filter(Boolean)
          .join(" · "),
  });

  // 5. Apresentação: mesmas sub-etapas de data da visita.
  const etapaApres = etapa("apresentacao");
  const apresentando = fase === "apresentacao" || (fase === "com_cliente" && apresentacao?.status === "aguardando_cliente");
  nos.push({
    id: "apresentacao",
    titulo: "Apresentação",
    quem: apresentacao?.status === "aguardando_cliente" ? "cliente" : "brmed",
    estado: concluida ? "feito" : apresentando ? "agora" : "pendente",
    dias: apresentando || concluida ? dias(etapaApres?.inicio, etapaApres?.fim) : null,
    filhos: passosDoAgendamento(apresentacao, apresentando, "apresentacao"),
  });

  // 6. Entrega.
  nos.push({
    id: "entrega",
    titulo: "AEP entregue",
    quem: "auto",
    estado: concluida ? "feito" : "pendente",
    detalhe: concluida && jornada.entrega.data ? formatDiaMes(jornada.entrega.data) : null,
  });
  return nos;
}

// ---------- Desenho: o mesmo do "Onde está sua AEP", em pé para caber na gaveta ----------

const LARGURA = 520;
const X_CENTRO = 165;
// Visita à esquerda, questionário à direita; os dois saem da triagem e voltam na elaboração.
const X_RAMO = [40, 290];
const LINHA = 62;
const CINZA = "#BFC3C6";

type Ponto = No & { x: number; y: number; largura: number; ramo?: boolean };

function tamanhoDo(no: Ponto) {
  if (no.id === "entrega") return 22;
  return no.estado === "agora" ? 36 : 30;
}

function plural(n: number) {
  return `${n} ${n === 1 ? "dia" : "dias"}`;
}

// Etapa com sub-etapas no eixo (a apresentação) mostra só a sub-etapa de agora.
function resumo(no: No) {
  const atual = no.filhos?.find((filho) => filho.estado === "agora");
  const partes = [
    atual ? [atual.titulo, atual.detalhe].filter(Boolean).join(" · ") : no.detalhe,
    no.dias !== null && no.dias !== undefined && no.estado !== "pendente" ? plural(no.dias) : null,
  ];
  return partes.filter(Boolean).join(" · ") || null;
}

function montarDesenho(nos: No[]) {
  const pontos: Ponto[] = [];
  // `desde`: o ramo mais curto desce reto até o fim do mais longo antes de curvar para a elaboração.
  const trechos: Array<{ de: Ponto; para: Ponto; desde?: number }> = [];
  const cabecalhos: Array<{ ramo: No; x: number; y: number }> = [];
  let anteriores: Ponto[] = [];
  let y = 22;
  let fundoDosRamos = 0;
  const ligar = (ponto: Ponto) => {
    anteriores.forEach((de) => trechos.push({ de, para: ponto, desde: de.ramo ? fundoDosRamos : undefined }));
    pontos.push(ponto);
  };

  for (const no of nos) {
    if (!no.ramos) {
      const ponto: Ponto = { ...no, detalhe: resumo(no), x: X_CENTRO, y, largura: LARGURA - X_CENTRO - 28 };
      ligar(ponto);
      anteriores = [ponto];
      y += LINHA;
      continue;
    }
    const sozinho = no.ramos.length === 1;
    // Sem curvas (um ramo só) o ramo fica mais perto da triagem e da elaboração.
    const inicio = y + (sozinho ? 40 : 70);
    const finais: Ponto[] = [];
    let fundo = inicio;
    no.ramos.forEach((ramo, indice) => {
      // Um ramo só (sem visita) fica no eixo, com a largura toda para os rótulos.
      const x = sozinho ? X_CENTRO : X_RAMO[indice];
      cabecalhos.push({ ramo, x, y: inicio - 40 });
      const passos = ramo.filhos ?? [{ ...ramo, id: `${ramo.id}-unico`, titulo: ramo.detalhe ?? ramo.titulo, detalhe: null }];
      let de = anteriores;
      passos.forEach((passo, posicao) => {
        const ponto: Ponto = {
          ...passo,
          x,
          y: inicio + posicao * LINHA,
          largura: sozinho || indice === 1 ? LARGURA - x - 28 : X_RAMO[1] - x - 50,
          ramo: true,
        };
        de.forEach((origem) => trechos.push({ de: origem, para: ponto }));
        pontos.push(ponto);
        de = [ponto];
        fundo = Math.max(fundo, ponto.y);
      });
      finais.push(...de);
    });
    anteriores = finais;
    fundoDosRamos = fundo;
    y = fundo + (sozinho ? LINHA + 10 : 132);
  }
  return { pontos, trechos, cabecalhos, altura: y - LINHA + 40 };
}

function concluido(no: No) {
  return no.estado === "feito";
}

// Trecho entre dois nós: cheio na cor de quem fez a etapa de origem quando a de destino já foi
// alcançada; tracejado cinza quando ainda não (ou quando o ramo não existe).
function Trecho({ de, para, desde }: { de: Ponto; para: Ponto; desde?: number }) {
  const cheio = concluido(de) && (para.estado === "feito" || para.estado === "agora");
  // Curvas longe dos rótulos: na saída da triagem a curva se endireita cedo; na volta, tarde.
  const base = desde ?? de.y;
  const [c1, c2] = desde !== undefined ? [100, 40] : [40, 100];
  const d =
    de.x === para.x
      ? `M${de.x} ${de.y} L ${para.x} ${para.y}`
      : `M${de.x} ${de.y} L ${de.x} ${base} C ${de.x} ${base + c1}, ${para.x} ${para.y - c2}, ${para.x} ${para.y}`;
  return <path d={d} fill="none" strokeWidth={4} stroke={cheio ? COR[de.quem] : CINZA} strokeDasharray={cheio ? undefined : "8 7"} />;
}

function Marcador({ no }: { no: Ponto }) {
  const tamanho = tamanhoDo(no);
  const cor = COR[no.quem];
  const estilo: React.CSSProperties = { left: no.x - tamanho / 2, top: no.y - tamanho / 2, width: tamanho, height: tamanho };
  if (no.id === "entrega") {
    return (
      <span
        className="absolute rotate-45 rounded-[5px]"
        style={{
          ...estilo,
          background: no.estado === "feito" ? "#2CAD6E" : "hsl(var(--card))",
          border: no.estado === "feito" ? undefined : "3px solid hsl(var(--foreground))",
        }}
      />
    );
  }
  if (no.estado === "agora") {
    return (
      <>
        <span
          aria-hidden="true"
          className="absolute animate-ping rounded-full opacity-40 [animation-duration:1.8s] motion-reduce:animate-none"
          style={{ ...estilo, background: cor }}
        />
        <span className="absolute rounded-full bg-card" style={{ ...estilo, border: `4px solid ${cor}`, boxShadow: `0 0 0 7px ${cor}2E` }} />
      </>
    );
  }
  if (no.estado === "feito") {
    return (
      <span className="absolute flex items-center justify-center rounded-full" style={{ ...estilo, background: cor }}>
        <Check className="h-4 w-4 text-white" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span
      className={cn("absolute flex items-center justify-center rounded-full border-2 bg-card text-[#9EA2A3]", no.estado === "na" && "border-dashed")}
      style={{ ...estilo, borderColor: CINZA }}
    >
      {no.estado === "na" ? <Minus className="h-3.5 w-3.5" /> : null}
    </span>
  );
}

function Rotulo({ no }: { no: Ponto }) {
  const agora = no.estado === "agora";
  const cor = agora ? COR[no.quem] : undefined;
  const apagado = no.estado === "pendente" || no.estado === "na";
  return (
    <div className="pointer-events-none absolute" style={{ left: no.x + tamanhoDo(no) / 2 + 10, top: no.y - 19, width: no.largura }}>
      <p
        className={cn("truncate font-display text-sm", agora ? "font-bold" : "font-semibold", apagado && "text-muted-foreground")}
        style={{ color: cor }}
        title={no.titulo}
      >
        {agora ? `${no.titulo} · agora` : no.titulo}
      </p>
      {/* O passo e a data numa linha só, menor e cinza: "Data marcada 08/11/26 às 14:00". */}
      {no.passo || no.detalhe ? (
        <p
          className={cn("truncate text-xs", !agora && "text-muted-foreground")}
          style={{ color: cor }}
          title={[no.passo, no.detalhe].filter(Boolean).join(" ")}
        >
          {[no.passo, no.detalhe].filter(Boolean).join(" ")}
        </p>
      ) : null}
    </div>
  );
}

// "Onde está esta AEP", na visão da BR MED: os dois ramos em paralelo, cada um até o seu relatório,
// que a ST junta na elaboração da AEP.
// Com `preencher` (no card) ocupa a altura que tiver e só o desenho rola, com a legenda parada no topo.
export function ArvoreDaUnidade({ unidade, preencher = false }: { unidade: ClienteUnidade; preencher?: boolean }) {
  const { pontos, trechos, cabecalhos, altura } = montarDesenho(arvoreDaUnidade(unidade));
  return (
    <section aria-labelledby="arvore-titulo" className={cn(preencher && "flex min-h-0 flex-1 flex-col")}>
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
        <h3 id="arvore-titulo" className="mr-auto text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Onde está esta AEP
        </h3>
        {(["brmed", "psicologia", "cliente", "auto"] as const).map((quem) => (
          <span key={quem} className="inline-flex items-center gap-1.5 text-[0.6875rem] text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COR[quem] }} aria-hidden="true" />
            {QUEM_TEXTO[quem]}
          </span>
        ))}
      </div>
      <div className={cn(preencher ? "min-h-0 flex-1 overflow-auto pb-5" : "overflow-x-auto")}>
        <div
          className="relative"
          style={{ width: LARGURA, height: altura }}
          role="img"
          aria-label={pontos.map((no) => [no.titulo, no.passo, no.detalhe].filter(Boolean).join(": ")).join("; ")}
        >
          <svg width={LARGURA} height={altura} className="absolute inset-0" aria-hidden="true">
            {trechos.map(({ de, para, desde }) => (
              <Trecho key={`${de.id}-${para.id}`} de={de} para={para} desde={desde} />
            ))}
          </svg>
          {cabecalhos.map(({ ramo, x, y }) => (
            <p
              key={ramo.id}
              className="absolute text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground"
              style={{ left: x + 18, top: y }}
              aria-hidden="true"
            >
              {ramo.titulo}
              {ramo.dias !== null && ramo.dias !== undefined ? (
                <span className="font-normal normal-case tracking-normal"> · {plural(ramo.dias)}</span>
              ) : null}
            </p>
          ))}
          {pontos.map((no) => (
            <div key={no.id} aria-hidden="true">
              <Marcador no={no} />
              <Rotulo no={no} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
