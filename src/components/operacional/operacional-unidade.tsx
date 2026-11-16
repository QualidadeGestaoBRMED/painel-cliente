"use client";

import { useEffect, useState } from "react";

import Link from "next/link";

import { AlertTriangle, CalendarPlus, Check, ExternalLink, History, Loader2, Paperclip, Plus, RotateCw, X } from "lucide-react";

import { dataHora } from "@/src/components/operacional/formato";
import { AnexosDaDemanda, pendenciaDosAnexos, useAnexos } from "@/src/components/operacional/operacional-anexos";
import { ArvoreDaUnidade } from "@/src/components/operacional/operacional-arvore";
import { QUESTIONARIO_LABEL } from "@/src/components/operacional/fases";
import { SeloFase } from "@/src/components/operacional/operacional-kanban";
import { CopiarLink } from "@/src/components/operacional/copiar-link";
import { Button } from "@/src/components/ui/button";
import { linkDaDemanda } from "@/src/lib/links-operacional";
import { cn } from "@/src/lib/utils";
import type {
  ClienteAgendamento,
  ClienteUnidade,
  ClienteVisitaStatus,
  OperacionalFalha,
  OperacionalQuestionario,
} from "@/src/types/cliente";

const STATUS: Record<ClienteVisitaStatus, { label: string; cor: string }> = {
  a_agendar: { label: "Sem datas", cor: "bg-[#9BD5E1] text-[#193B4F]" },
  aguardando_cliente: { label: "Cliente escolhendo", cor: "bg-[#CC851E] text-white" },
  marcada: { label: "Marcada", cor: "bg-card text-[#007891] shadow-[inset_0_0_0_1.5px_#7EBFCC]" },
  realizada: { label: "Realizada", cor: "bg-[#007891] text-white" },
};

const CAMPO =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

async function enviar(url: string, corpo?: unknown, method = "POST"): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method,
      headers: corpo ? { "Content-Type": "application/json" } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (response.ok) return null;
    const dados = await response.json().catch(() => ({}));
    return dados?.error ?? dados?.detail ?? `Falha (${response.status}).`;
  } catch {
    return "A Jornada não respondeu.";
  }
}

// Datas que a ST sugere; o cliente escolhe uma na home dele.
// `url` recebe `{ datas }`: as datas de um agendamento existente ou de uma visita nova.
function SugerirDatas({ url, onFeito, onCancelar }: { url: string; onFeito: () => void; onCancelar: () => void }) {
  const [datas, setDatas] = useState([""]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const preenchidas = datas.filter(Boolean);

  const confirmar = async (event: React.FormEvent) => {
    event.preventDefault();
    // Horário local do navegador ≈ Brasília; a Jornada confere de novo e recusa data passada.
    if (preenchidas.some((valor) => new Date(valor).getTime() <= Date.now())) {
      setErro("As datas precisam ser no futuro.");
      return;
    }
    setEnviando(true);
    setErro(null);
    const falha = await enviar(url, { datas: preenchidas });
    setEnviando(false);
    if (falha) setErro(falha);
    else onFeito();
  };

  return (
    <form onSubmit={confirmar} className="mt-3 space-y-2 rounded-lg bg-muted/50 p-3">
      <p className="text-xs text-muted-foreground">Horário de Brasília</p>
      {datas.map((valor, index) => (
        <input
          key={index}
          type="datetime-local"
          aria-label={`Data ${index + 1}`}
          value={valor}
          onChange={(event) => setDatas((atual) => atual.map((item, i) => (i === index ? event.target.value : item)))}
          className={CAMPO}
        />
      ))}
      {datas.length < 3 ? (
        <button type="button" onClick={() => setDatas((atual) => [...atual, ""])} className="text-xs font-medium text-primary hover:underline">
          + outra data
        </button>
      ) : null}
      {erro ? <p className="text-xs text-destructive">{erro}</p> : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={enviando || preenchidas.length === 0}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Enviar ao cliente
        </Button>
      </div>
    </form>
  );
}

// Uma visita ou a apresentação: data e as ações da ST conforme o momento. Sem `titulo` (a
// apresentação), o status já está no cabeçalho do bloco.
// Motivos de cancelar uma visita; "Outro" abre o texto livre. Vão para o histórico como um texto só.
const MOTIVOS_CANCELAR_VISITA = [
  "Adicionada por engano",
  "Unidade errada",
  "A unidade não terá mais visita",
  "O cliente desistiu da visita",
] as const;
const OUTRO = "Outro";

function motivoDoCancelamento(marcados: string[], outro: string): string {
  return marcados.map((item) => (item === OUTRO ? `${OUTRO}: ${outro.trim()}` : item)).join("; ");
}

function LinhaAgendamento({
  titulo,
  agendamento,
  base,
  vencidas,
  cancelarUrl,
  onAlterada,
}: {
  titulo?: string;
  agendamento: ClienteAgendamento;
  base: string;
  // As últimas datas sugeridas que venceram sem resposta, enquanto a BR MED não sugere outras.
  vencidas?: Vencidas | null;
  // Só a visita em aberto pode ser cancelada (adicionada por engano, ou que não vai mais acontecer).
  cancelarUrl?: string;
  onAlterada: () => void;
}) {
  const [sugerindo, setSugerindo] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [motivos, setMotivos] = useState<string[]>([]);
  const [outro, setOutro] = useState("");
  const comOutro = motivos.includes(OUTRO);
  const motivoValido = motivos.length > 0 && (!comOutro || outro.trim().length >= 3);
  const alternarMotivo = (item: string) =>
    setMotivos((atual) => (atual.includes(item) ? atual.filter((marcado) => marcado !== item) : [...atual, item]));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const meta = STATUS[agendamento.status];
  const semResposta = agendamento.status === "a_agendar" ? vencidas : null;
  const aberta = agendamento.status !== "realizada";

  const cancelar = async () => {
    if (!cancelarUrl) return;
    setEnviando(true);
    setErro(null);
    const falha = await enviar(cancelarUrl, { motivo: motivoDoCancelamento(motivos, outro) });
    setEnviando(false);
    if (falha) return setErro(falha);
    setCancelando(false);
    onAlterada();
  };

  const realizada = async () => {
    setEnviando(true);
    setErro(null);
    const falha = await enviar(`${base}/realizada`);
    setEnviando(false);
    if (falha) setErro(falha);
    else onAlterada();
  };

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      {titulo ? (
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold">{titulo}</span>
          <span className={cn("rounded-full px-2 py-px text-[0.6875rem] font-semibold", meta.cor)}>{meta.label}</span>
        </div>
      ) : null}
      {agendamento.data ? (
        <p className={cn("text-sm", titulo ? "mt-0.5 text-muted-foreground" : "font-medium")}>{dataHora(agendamento.data)}</p>
      ) : null}
      {agendamento.status === "aguardando_cliente" ? (
        <p className="mt-0.5 text-sm text-muted-foreground">Sugeridas: {agendamento.opcoes.map(dataHora).join(" · ")}</p>
      ) : null}
      {semResposta ? (
        <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Datas venceram sem resposta em {dataHora(semResposta.em)}
        </p>
      ) : null}

      {aberta && !sugerindo && !cancelando ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {agendamento.status === "marcada" ? (
            <Button size="sm" onClick={realizada} disabled={enviando}>
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Marcar como realizada
            </Button>
          ) : null}
          <Button size="sm" variant={agendamento.status === "a_agendar" ? "default" : "outline"} onClick={() => setSugerindo(true)}>
            <CalendarPlus className="h-4 w-4" />
            {agendamento.status === "a_agendar"
              ? semResposta
                ? "Sugerir novas datas"
                : "Sugerir datas"
              : agendamento.status === "marcada"
                ? "Remarcar"
                : "Trocar datas"}
          </Button>
          {cancelarUrl ? (
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setCancelando(true)}>
              <X className="h-4 w-4" />
              Cancelar visita
            </Button>
          ) : null}
        </div>
      ) : null}
      {cancelando ? (
        <div className="mt-3 rounded-lg bg-muted/50 p-3">
          <fieldset>
            <legend className="text-sm font-medium">Por que a visita foi cancelada?</legend>
            <div className="mt-2 grid gap-1.5">
              {[...MOTIVOS_CANCELAR_VISITA, OUTRO].map((item) => (
                <label key={item} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={motivos.includes(item)}
                    onChange={() => alternarMotivo(item)}
                    className="h-4 w-4 accent-[#007891]"
                  />
                  {item}
                </label>
              ))}
            </div>
            {comOutro ? (
              <textarea
                aria-label="Outro motivo"
                value={outro}
                onChange={(event) => setOutro(event.target.value)}
                maxLength={300}
                rows={2}
                autoFocus
                placeholder="Descreva o motivo"
                className="mt-2 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              />
            ) : null}
          </fieldset>
          <p className="mt-1.5 text-xs text-muted-foreground">
            A visita sai da tela do cliente e fica no histórico. Sem outra visita, a demanda volta para a Triagem ST.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" onClick={cancelar} disabled={enviando || !motivoValido}>
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Cancelar visita
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCancelando(false)} disabled={enviando}>
              Voltar
            </Button>
          </div>
        </div>
      ) : null}
      {sugerindo ? (
        <SugerirDatas
          url={`${base}/datas`}
          onCancelar={() => setSugerindo(false)}
          onFeito={() => {
            setSugerindo(false);
            onAlterada();
          }}
        />
      ) : null}
      {erro ? <p className="mt-2 text-xs text-destructive">{erro}</p> : null}
    </li>
  );
}

// Triagem ST: a pergunta da visita. "Sim" abre as datas que vão para o cliente escolher (a visita
// nasce com elas); "Não" pede confirmação e a demanda segue só com o questionário.
function TemVisita({ url, decidindo, onSemVisita, onFeito }: { url: string; decidindo: boolean; onSemVisita: () => void; onFeito: () => void }) {
  const [resposta, setResposta] = useState<"sim" | "nao" | null>(null);
  const opcao = (valor: "sim" | "nao", rotulo: string) => (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors",
        resposta === valor ? "border-[#007891] bg-[#007891]/5 text-foreground" : "border-border hover:bg-muted",
      )}
    >
      <input
        type="radio"
        name="tem-visita"
        value={valor}
        checked={resposta === valor}
        onChange={() => setResposta(valor)}
        className="h-4 w-4 accent-[#007891]"
      />
      {rotulo}
    </label>
  );
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Essa avaliação terá visita técnica?</legend>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {opcao("sim", "Sim")}
        {opcao("nao", "Não")}
      </div>
      {resposta === "sim" ? <SugerirDatas url={url} onCancelar={() => setResposta(null)} onFeito={onFeito} /> : null}
      {resposta === "nao" ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 p-3">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">A demanda segue só com o questionário.</p>
          <Button size="sm" onClick={onSemVisita} disabled={decidindo}>
            {decidindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Confirmar sem visita
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}

type Tom = "agir" | "cliente" | "feito" | "espera";
const TOM: Record<Tom, string> = {
  agir: "bg-[#007891] text-white",
  cliente: "bg-[#CC851E] text-white",
  feito: "bg-[#007891]/10 text-[#00627A]",
  espera: "bg-muted text-muted-foreground",
};

// Um passo da ST (visita, relatório, apresentação) num cartão próprio: número, nome, status e o
// conteúdo. O passo em que a demanda está agora fica em destaque.
function Bloco({
  numero,
  titulo,
  status,
  tom,
  ativo,
  children,
}: {
  numero: number;
  titulo: string;
  status: string;
  tom: Tom;
  ativo: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={titulo}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border bg-card",
        ativo ? "border-[#007891] shadow-[0_0_0_3px_rgba(0,120,145,0.12)]" : "border-border",
      )}
    >
      <header className="flex items-center gap-2.5 border-b border-border px-4 py-2.5">
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold",
            ativo ? "bg-[#007891] text-white" : "bg-muted text-muted-foreground",
          )}
          aria-hidden="true"
        >
          {numero}
        </span>
        <h3 className="min-w-0 truncate font-display text-sm font-semibold">{titulo}</h3>
        <span className={cn("ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", TOM[tom])}>{status}</span>
      </header>
      <div className="flex-1 px-4 py-3">{children}</div>
    </section>
  );
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

type Evento = { type: string; actor: string; payload: Record<string, unknown>; at: string };
type Vencidas = { em: string; opcoes: string[] };
type Tipo = "visit" | "presentation";

const NOME: Record<Tipo, string> = { visit: "visita", presentation: "apresentação" };

function datas(payload: Record<string, unknown>) {
  const opcoes = Array.isArray(payload.options) ? (payload.options as string[]) : [];
  return opcoes.map(dataHora).join(", ");
}

// Datas que venceram sem resposta e ainda não foram trocadas por outras: o último vencimento do tipo,
// se depois dele a BR MED não sugeriu de novo.
function vencidasDe(historico: Evento[] | null, tipo: Tipo): Vencidas | null {
  const doTipo = (historico ?? []).filter((evento) => evento.type === `${tipo}.options_expired` || evento.type === `${tipo}.options_proposed`);
  const ultimo = doTipo.at(-1);
  if (!ultimo || ultimo.type !== `${tipo}.options_expired`) return null;
  return { em: ultimo.at, opcoes: Array.isArray(ultimo.payload.options) ? (ultimo.payload.options as string[]) : [] };
}

function quem(actor: string) {
  if (actor === "system") return "automático";
  if (actor === "copsoq") return "COPSOQ";
  if (actor.startsWith("client:")) return `cliente · ${actor.slice(7)}`;
  return actor.replace(/^staff:/, "");
}

// O que cada evento quer dizer para a equipe; os que não importam aqui (progresso do quórum) ficam de fora.
function descrever(evento: Evento): { texto: string; alerta?: boolean } | null {
  const [tipo, acao] = evento.type.split(".") as [string, string];
  const nome = NOME[tipo as Tipo];
  if (nome) {
    if (acao === "options_proposed") return { texto: `Datas sugeridas (${nome}): ${datas(evento.payload)}` };
    if (acao === "options_expired")
      return {
        texto: `Datas venceram sem resposta (${nome})`,
        alerta: true,
      };
    if (acao === "confirmed") return { texto: `Cliente escolheu ${dataHora(String(evento.payload.confirmed_for ?? ""))} (${nome})` };
    if (acao === "done") return { texto: `${nome === "visita" ? "Visita" : "Apresentação"} realizada` };
    if (acao === "added") return { texto: "Visita adicionada" };
    if (acao === "canceled") return { texto: `Visita cancelada${evento.payload.reason ? `: ${evento.payload.reason}` : ""}`, alerta: true };
    if (acao === "none") return { texto: tipo === "visit" ? "Sem visita" : "Sem apresentação" };
    if (acao === "restored") return { texto: "Apresentação de volta" };
    if (acao === "report_attached") return { texto: `Relatório da visita anexado: ${String(evento.payload.filename ?? "")}` };
  }
  switch (evento.type) {
    case "request.accepted":
      return { texto: "Solicitação aprovada" };
    case "campaign.dispatched":
      return { texto: "Questionário enviado" };
    case "campaign.quorum_reached":
      return { texto: "Quórum mínimo atingido" };
    case "campaign.collection_closed":
      if (evento.payload.reason === "quorum") return { texto: "Quórum atingido: coleta encerrada, em análise" };
      return { texto: `Questionário: ${STATUS_COPSOQ[String(evento.payload.to)] ?? String(evento.payload.to)}` };
    case "campaign.processing_requested":
      return { texto: "Processamento da pesquisa pedido ao COPSOQ" };
    case "campaign.processed":
      return { texto: "Pesquisa processada no COPSOQ" };
    case "campaign.renewed":
      return { texto: "Questionário recriado no COPSOQ (pesquisa nova)" };
    case "campaign.collection_reopened":
    case "campaign.status_changed":
      return { texto: `Questionário: ${STATUS_COPSOQ[String(evento.payload.to)] ?? String(evento.payload.to)}` };
    case "campaign.failed":
      return { texto: `${FALHA[evento.payload.effect as OperacionalFalha["etapa"]] ?? "Falha no COPSOQ"}: ${String(evento.payload.failure ?? "")}`, alerta: true };
    case "campaign.retried":
      return { texto: "Nova tentativa no COPSOQ" };
    case "aep.delivered":
      return { texto: "AEP entregue sem apresentação" };
    case "demand.archived":
      return { texto: `Demanda arquivada${evento.payload.reason ? `: ${evento.payload.reason}` : ""}`, alerta: true };
    case "demand.unarchived":
      return { texto: "Demanda desarquivada" };
    case "campaign.report_attached":
      return { texto: `Relatório do questionário anexado: ${String(evento.payload.filename ?? "")}` };
    case "aep.ready":
      return { texto: `AEP pronta: ${String(evento.payload.filename ?? "")}` };
    case "demand.attachment_added":
      return { texto: `Anexo adicionado: ${String(evento.payload.filename ?? "")}` };
    case "demand.attachment_removed":
      return { texto: `Anexo removido: ${String(evento.payload.filename ?? "")}`, alerta: true };
    default:
      return null;
  }
}

// O status do COPSOQ como o histórico conta a mudança.
const STATUS_COPSOQ: Record<string, string> = {
  agendada: "aguardando o disparo",
  em_andamento: "coleta reaberta",
  em_avaliacao: "coleta encerrada, em análise",
  finalizado: "finalizado",
  arquivado: "arquivado",
};

const FALHA: Record<OperacionalFalha["etapa"], string> = {
  create_campaign: "O COPSOQ não criou a pesquisa",
  dispatch_campaign: "O COPSOQ não disparou o questionário",
  campaign_status: "O COPSOQ não recebeu o status do questionário",
  process_campaign: "O COPSOQ não processou a pesquisa",
};

type AcaoQ = { status: "em_andamento" | "em_avaliacao" | "finalizado" | "arquivado"; rotulo: string; aviso: string; perigo?: boolean };

const ARQUIVAR: AcaoQ = {
  status: "arquivado",
  rotulo: "Arquivar",
  aviso: "O questionário sai da demanda: ninguém responde nem recebe reenvio, e a AEP segue sem ele.",
  perigo: true,
};
const FINALIZAR: AcaoQ = {
  status: "finalizado",
  rotulo: "Finalizar",
  aviso: "A pesquisa fecha no COPSOQ: ninguém mais responde nem recebe reenvio.",
};
const REABRIR: AcaoQ = {
  status: "em_andamento",
  rotulo: "Reabrir coleta",
  aviso: "A equipe volta a responder e a receber reenvios (o cliente pediu mais prazo).",
};

// O que a equipe pode fazer com o questionário em cada status. Só `em_coleta` aceita respostas no COPSOQ.
const ACOES_Q: Record<OperacionalQuestionario, AcaoQ[]> = {
  // Antes do disparo não há coleta para mexer: para o questionário não sair, arquiva-se a demanda.
  agendado: [],
  em_coleta: [
    {
      status: "em_avaliacao",
      rotulo: "Encerrar coleta",
      aviso:
        "Ninguém mais responde nem recebe reenvio. O COPSOQ processa a pesquisa (scores e relatórios) e ela vai para a análise da psicologia, mesmo sem o quórum.",
    },
    ARQUIVAR,
  ],
  em_analise: [REABRIR, FINALIZAR, ARQUIVAR],
  finalizado: [REABRIR],
  arquivado: [
    {
      status: "em_andamento",
      rotulo: "Reativar",
      aviso:
        "Se já tinha saído, a coleta reabre. Se não, uma pesquisa nova é criada no COPSOQ com a planilha da solicitação e sai na data do disparo (o que foi editado nos participantes da anterior não vem junto).",
    },
  ],
};

const TOM_Q: Record<OperacionalQuestionario, Tom> = {
  agendado: "espera",
  em_coleta: "cliente",
  em_analise: "agir",
  finalizado: "feito",
  arquivado: "espera",
};

// O questionário no COPSOQ: o status, encerrar ou reabrir a coleta, e a falha que espera nova tentativa.
function QuestionarioDaDemanda({ unidade, numero, onAlterada }: { unidade: ClienteUnidade; numero: number; onAlterada: () => void }) {
  const [confirmando, setConfirmando] = useState<AcaoQ | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { jornada } = unidade;
  const questionario = jornada.questionario ?? null;
  const falha = jornada.falha ?? null;
  const base = `/api/operacional/demandas/${unidade.id}/questionario`;

  const executar = async (url: string, corpo?: unknown) => {
    setEnviando(true);
    setErro(null);
    const problema = await enviar(url, corpo);
    setEnviando(false);
    if (problema) return setErro(problema);
    setConfirmando(null);
    onAlterada();
  };

  if (!questionario) {
    return (
      <Bloco numero={numero} titulo="Questionário" status="Sem questionário" tom="espera" ativo={false}>
        <Nota>A demanda não tem questionário.</Nota>
      </Bloco>
    );
  }
  const acoes = ACOES_Q[questionario];
  return (
    <Bloco numero={numero} titulo="Questionário" status={QUESTIONARIO_LABEL[questionario]} tom={TOM_Q[questionario]} ativo={jornada.fase === "com_psicologia"}>
      {falha ? (
        <div className="mb-3 flex flex-wrap items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-destructive">{FALHA[falha.etapa]}</p>
            {falha.mensagem ? <p className="mt-0.5 break-words text-xs text-muted-foreground">{falha.mensagem}</p> : null}
            {falha.em ? <p className="mt-0.5 text-xs text-muted-foreground">{dataHora(falha.em)}</p> : null}
          </div>
          <Button size="sm" variant="outline" onClick={() => executar(`${base}/tentar-de-novo`)} disabled={enviando}>
            {enviando && !confirmando ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />}
            Tentar de novo
          </Button>
        </div>
      ) : null}
      {questionario === "agendado" ? (
        <Nota>
          {jornada.questionarioPrevistoEm ? `O questionário sai em ${dataHora(jornada.questionarioPrevistoEm)}. ` : "O questionário ainda não saiu. "}
          Se a demanda não vai mais acontecer, arquive a demanda pelo menu ⋮: o disparo é cancelado.
        </Nota>
      ) : null}
      {questionario === "em_coleta" ? <Nota>Só em coleta a equipe responde e recebe reenvio. Para finalizar, encerre a coleta antes: o COPSOQ processa a pesquisa na análise.</Nota> : null}
      {jornada.processandoDesde ? (
        <Nota>O COPSOQ está processando a pesquisa (scores e relatórios) desde {dataHora(jornada.processandoDesde)}.</Nota>
      ) : null}
      {confirmando ? (
        <div className="mt-3 rounded-lg bg-muted/50 p-3">
          <p className="text-sm">{confirmando.aviso}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={confirmando.perigo ? "destructive" : "default"}
              onClick={() => executar(`${base}/status`, { status: confirmando.status })}
              disabled={enviando}
            >
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {confirmando.rotulo}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmando(null)} disabled={enviando}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : acoes.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {acoes.map((acao) => (
            <Button
              key={acao.status}
              size="sm"
              variant="outline"
              className={cn(acao.perigo && "text-destructive hover:text-destructive")}
              onClick={() => setConfirmando(acao)}
            >
              {acao.rotulo}
            </Button>
          ))}
        </div>
      ) : null}
      {erro ? <p className="mt-1.5 text-xs text-destructive">{erro}</p> : null}
    </Bloco>
  );
}

// Visita realizada, ou marcada para uma data que já passou (aconteceu, ou deveria): marca-se como realizada.
function podeCancelarVisita(visita: ClienteAgendamento): boolean {
  if (visita.status === "realizada") return false;
  return !(visita.status === "marcada" && visita.data && new Date(visita.data).getTime() <= Date.now());
}

const PRIMEIROS = 8;

// O que aconteceu, do mais novo ao mais antigo; os primeiros eventos e um "Ver mais" para o resto.
// Com `semTitulo` (na aba do card) o título fica na aba.
function Historico({ historico, semTitulo = false }: { historico: Evento[] | null; semTitulo?: boolean }) {
  const [todos, setTodos] = useState(false);
  const itens = (historico ?? [])
    .map((evento) => ({ evento, descricao: descrever(evento) }))
    .filter((item): item is { evento: Evento; descricao: NonNullable<ReturnType<typeof descrever>> } => item.descricao !== null)
    .reverse();
  const visiveis = todos ? itens : itens.slice(0, PRIMEIROS);
  return (
    <section className={cn(!semTitulo && "mt-6 border-t border-border pt-4")} aria-label="Histórico">
      {semTitulo ? null : <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Histórico</h3>}
      {historico === null ? (
        <p className="py-4 text-sm text-muted-foreground">Carregando o histórico.</p>
      ) : itens.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">Nada registrado ainda.</p>
      ) : (
        <>
          <ol className={cn("space-y-3", !semTitulo && "mt-3")}>
            {visiveis.map(({ evento, descricao }, index) => (
              <li key={`${evento.at}-${index}`} className="grid grid-cols-[0.75rem_minmax(0,1fr)] gap-x-2.5">
                <span className={cn("mt-1.5 h-2 w-2 rounded-full", descricao.alerta ? "bg-amber-500" : "bg-border")} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm">{descricao.texto}</p>
                  <p className="text-xs text-muted-foreground">
                    {dataHora(evento.at)} · {quem(evento.actor)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {itens.length > PRIMEIROS ? (
            <button type="button" onClick={() => setTodos((atual) => !atual)} className="mt-3 text-sm font-medium text-primary hover:underline">
              {todos ? "Ver menos" : `Ver mais (${itens.length - PRIMEIROS})`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

// Histórico da demanda; recarrega a cada versão da unidade (depois de uma ação, o grupo volta da Jornada).
function useHistorico(unidade: ClienteUnidade | null) {
  const [historico, setHistorico] = useState<Evento[] | null>(null);
  useEffect(() => {
    if (!unidade) return;
    let cancelado = false;
    fetch(`/api/operacional/demandas/${unidade.id}/historico`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((dados) => !cancelado && setHistorico(Array.isArray(dados) ? dados : null))
      .catch(() => !cancelado && setHistorico(null));
    return () => {
      cancelado = true;
    };
  }, [unidade]);
  return historico;
}

// As datas da demanda, cada uma no seu bloco: a visita e a apresentação. Os arquivos (relatório da
// visita e outros) ficam à parte, em Anexos. A segurança pode pedir outra visita a qualquer momento.
function AgendasDaDemanda({ unidade, historico, onAlterada }: { unidade: ClienteUnidade; historico: Evento[] | null; onAlterada: () => void }) {
  const [adicionando, setAdicionando] = useState(false);
  const [decidindo, setDecidindo] = useState(false);
  const [erroVisita, setErroVisita] = useState<string | null>(null);
  const [dispensando, setDispensando] = useState(false);
  const [erroApresentacao, setErroApresentacao] = useState<string | null>(null);

  const { jornada } = unidade;
  const fase = jornada.fase ?? "com_cliente";
  const visitas = jornada.visitas ?? [];
  const aberta = visitas.find((visita) => visita.status !== "realizada") ?? null;
  // Na Triagem ST a segurança decide: adiciona a visita já com datas, ou marca que não haverá.
  const emTriagem = fase === "triagem_st" && visitas.length === 0;
  const semVisita = visitas.length === 0 && !emTriagem;
  const semVisitaAgora = async () => {
    setDecidindo(true);
    setErroVisita(null);
    const falha = await enviar(`/api/operacional/demandas/${unidade.id}/visitas/sem-visita`);
    setDecidindo(false);
    if (falha) setErroVisita(falha);
    else onAlterada();
  };
  const demanda = `/api/operacional/demandas/${unidade.id}`;

  // 1. Visita
  const realizadas = visitas.filter((visita) => visita.status === "realizada").length;
  const statusVisita: [string, Tom] = emTriagem
    ? ["A definir", "agir"]
    : semVisita
      ? ["Sem visita", "espera"]
      : aberta
        ? [STATUS[aberta.status].label, aberta.status === "aguardando_cliente" ? "cliente" : "agir"]
        : [visitas.length > 1 ? `${realizadas} realizadas` : "Realizada", "feito"];

  // 3. Apresentação: só depois da AEP pronta (a Jornada recusa datas antes disso). É opcional: sem ela,
  // a AEP é entregue quando fica pronta.
  const apresentacao = jornada.apresentacao ?? null;
  const vencidasApresentacao = vencidasDe(historico, "presentation");
  const semApresentacao = Boolean(jornada.semApresentacaoEm);
  const apresentacaoLiberada = apresentacao !== null && (fase === "apresentacao" || fase === "concluida" || apresentacao.status !== "a_agendar");
  const podeDispensar = !semApresentacao && fase !== "concluida" && (!apresentacao || ["a_agendar", "aguardando_cliente"].includes(apresentacao.status));
  const alterarApresentacao = async (method: "POST" | "DELETE") => {
    setDecidindo(true);
    setErroApresentacao(null);
    const falha = await enviar(`${demanda}/apresentacao/sem-apresentacao`, undefined, method);
    setDecidindo(false);
    setDispensando(false);
    if (falha) setErroApresentacao(falha);
    else onAlterada();
  };
  const statusApresentacao: [string, Tom] = semApresentacao
    ? ["Sem apresentação", fase === "concluida" ? "feito" : "espera"]
    : !apresentacaoLiberada
    ? ["Após a AEP pronta", "espera"]
    : apresentacao!.status === "a_agendar"
      ? [vencidasApresentacao ? "Sem datas" : "Sugerir datas", "agir"]
      : apresentacao!.status === "aguardando_cliente"
        ? ["Cliente escolhendo", "cliente"]
        : apresentacao!.status === "marcada"
          ? ["Marcada", "agir"]
          : ["Realizada", "feito"];

  return (
    <div className="space-y-3">
      <Bloco
        numero={1}
        titulo="Visita técnica"
        status={statusVisita[0]}
        tom={statusVisita[1]}
        ativo={fase === "triagem_st" || fase === "visita_tecnica"}
      >
        {emTriagem ? <TemVisita url={`${demanda}/visitas`} decidindo={decidindo} onSemVisita={semVisitaAgora} onFeito={onAlterada} /> : null}
        {semVisita ? <Nota>A ST decidiu que não haverá visita.</Nota> : null}
        {visitas.length > 0 ? (
          <ul className="divide-y divide-border">
            {visitas.map((visita) => (
              <LinhaAgendamento
                key={visita.numero}
                titulo={visitas.length > 1 ? `Visita ${visita.numero}` : undefined}
                agendamento={visita}
                base={`${demanda}/agendamentos/visita`}
                vencidas={visita.status === "a_agendar" ? vencidasDe(historico, "visit") : null}
                cancelarUrl={podeCancelarVisita(visita) ? `${demanda}/visitas/cancelar` : undefined}
                onAlterada={onAlterada}
              />
            ))}
          </ul>
        ) : null}
        {adicionando ? (
          <SugerirDatas
            url={`${demanda}/visitas`}
            onCancelar={() => setAdicionando(false)}
            onFeito={() => {
              setAdicionando(false);
              onAlterada();
            }}
          />
        ) : aberta || emTriagem ? null : (
          // Depois da triagem: outra visita (ou, se a ST decidiu sem visita, voltar atrás).
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setAdicionando(true)}>
              <Plus className="h-4 w-4" />
              {visitas.length > 0 ? "Outra visita" : "Adicionar visita"}
            </Button>
          </div>
        )}
        {erroVisita ? <p className="mt-1.5 text-xs text-destructive">{erroVisita}</p> : null}
      </Bloco>

      <QuestionarioDaDemanda unidade={unidade} numero={2} onAlterada={onAlterada} />

      <Bloco numero={3} titulo="Apresentação" status={statusApresentacao[0]} tom={statusApresentacao[1]} ativo={fase === "apresentacao"}>
        {semApresentacao ? (
          <>
            <Nota>
              {fase === "concluida"
                ? "A AEP foi entregue sem apresentação."
                : "A ST decidiu que não haverá apresentação: a AEP é entregue assim que for anexada como pronta."}
            </Nota>
            {fase !== "concluida" ? (
              <Button className="mt-3" variant="outline" size="sm" onClick={() => alterarApresentacao("DELETE")} disabled={decidindo}>
                {decidindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Terá apresentação
              </Button>
            ) : null}
          </>
        ) : apresentacaoLiberada ? (
          <ul>
            <LinhaAgendamento
              agendamento={apresentacao!}
              base={`${demanda}/agendamentos/apresentacao`}
              vencidas={vencidasApresentacao}
              onAlterada={onAlterada}
            />
          </ul>
        ) : (
          <Nota>A ST sugere as datas depois de anexar a AEP pronta, na aba Anexos.</Nota>
        )}
        {podeDispensar ? (
          dispensando ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 p-3">
              <p className="min-w-0 flex-1 text-sm text-muted-foreground">
                {jornada.aepProntaEm ? "A AEP pronta é entregue agora e a demanda fica concluída." : "A AEP é entregue assim que for anexada como pronta."}
              </p>
              <Button size="sm" onClick={() => alterarApresentacao("POST")} disabled={decidindo}>
                {decidindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Confirmar sem apresentação
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDispensando(false)} disabled={decidindo}>
                Cancelar
              </Button>
            </div>
          ) : (
            <button type="button" className="mt-3 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => setDispensando(true)}>
              Não haverá apresentação
            </button>
          )
        ) : null}
        {erroApresentacao ? <p className="mt-1.5 text-xs text-destructive">{erroApresentacao}</p> : null}
      </Bloco>
    </div>
  );
}

type Aba = "agendas" | "anexos" | "historico";

// A demanda aberta, como um card do Pipefy: as agendas, os anexos e o
// histórico em abas de um lado, a árvore do outro. Ocupa a tela; só o conteúdo de cada parte rola.
export function OperacionalUnidade({
  unidade,
  grupo,
  grupoId,
  acoes,
  onClose,
  onAlterada,
}: {
  unidade: ClienteUnidade | null;
  grupo: string;
  grupoId: string;
  // Menu ⋮ da demanda (reenvio, participantes, arquivar).
  acoes?: React.ReactNode;
  onClose: () => void;
  onAlterada: () => void;
}) {
  const historico = useHistorico(unidade);
  const { documentos, recarregar } = useAnexos(unidade);
  const [aba, setAba] = useState<Aba>("agendas");
  useEffect(() => setAba("agendas"), [unidade?.id]);

  useEffect(() => {
    if (!unidade) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unidade, onClose]);

  if (!unidade) return null;

  const cabecalho = (
    <header className={cn("flex shrink-0 items-start gap-3 border-b border-border pb-4 pt-5", "px-7")}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-muted-foreground">{grupo}</p>
        <h2 id="unidade-titulo" className="truncate font-display text-xl font-semibold">
          {unidade.nome}
        </h2>
        {unidade.jornada.fase && unidade.jornada.fase !== "concluida" ? (
          <span className="mt-2 inline-block">
            <SeloFase fase={unidade.jornada.fase} elaboracao={unidade.jornada.elaboracao} />
          </span>
        ) : null}
      </div>
      <CopiarLink caminho={linkDaDemanda(unidade.id)} />
      {acoes}
      <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
        <X className="h-4 w-4" />
      </Button>
    </header>
  );
  const rodape = (
    <footer className={cn("shrink-0 border-t border-border py-3.5", "px-7")}>
      <Link
        href={`/?grupo=${encodeURIComponent(grupoId)}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        Ver como cliente
        <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </footer>
  );

  const pendencia = pendenciaDosAnexos(unidade);
  const eventos = historico?.filter((evento) => descrever(evento) !== null).length ?? 0;
  const abas: Array<{ id: Aba; label: string; contagem?: number; alerta?: boolean }> = [
    { id: "agendas", label: "Agendas" },
    { id: "anexos", label: "Anexos", contagem: documentos?.length, alerta: Boolean(pendencia) },
    { id: "historico", label: "Histórico", contagem: eventos || undefined },
  ];
  // O card ocupa a tela: a página não rola, só o conteúdo de cada aba e a árvore.
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in bg-foreground/40 p-3 sm:p-5" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unidade-titulo"
        onClick={(event) => event.stopPropagation()}
        className="mx-auto flex h-full w-full max-w-[76rem] animate-dialog-in flex-col overflow-hidden rounded-2xl bg-card shadow-xl motion-reduce:animate-none"
      >
        {cabecalho}
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_36rem] lg:grid-rows-1">
          <div className="flex min-h-0 min-w-0 flex-col">
            <div role="tablist" aria-label="Seções da demanda" className="flex shrink-0 gap-1 border-b border-border px-5">
              {abas.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={aba === item.id}
                  onClick={() => setAba(item.id)}
                  className={cn(
                    "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    aba === item.id ? "border-[#007891] text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.id === "anexos" ? <Paperclip className="h-4 w-4" /> : item.id === "historico" ? <History className="h-4 w-4" /> : null}
                  {item.label}
                  {item.contagem ? (
                    <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{item.contagem}</span>
                  ) : null}
                  {item.alerta ? <span className="h-2 w-2 rounded-full bg-[#007891]" aria-label="anexo pendente" /> : null}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto px-7 py-5">
              {aba === "agendas" ? (
                <AgendasDaDemanda key={unidade.id} unidade={unidade} historico={historico} onAlterada={onAlterada} />
              ) : aba === "anexos" ? (
                <AnexosDaDemanda
                  key={unidade.id}
                  unidade={unidade}
                  documentos={documentos}
                  onAlterada={() => {
                    recarregar();
                    onAlterada();
                  }}
                />
              ) : (
                <Historico key={unidade.id} historico={historico} semTitulo />
              )}
            </div>
          </div>
          <div className="flex min-h-0 min-w-0 flex-col border-t border-border bg-muted/20 pl-7 pr-3 pt-5 lg:border-l lg:border-t-0">
            <ArvoreDaUnidade unidade={unidade} preencher />
          </div>
        </div>
        {rodape}
      </div>
    </div>
  );
}
