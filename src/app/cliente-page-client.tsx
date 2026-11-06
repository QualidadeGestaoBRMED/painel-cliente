"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ArrowLeft, ChevronDown, Eye, Plus, X } from "lucide-react";

import { AjudaLink, GuiaBotao } from "@/src/components/cliente/cliente-ajuda";
import { ClientePendencias } from "@/src/components/cliente/cliente-atividades";
import { CampoBusca } from "@/src/components/cliente/cliente-busca";
import { ClienteEscolherData } from "@/src/components/cliente/cliente-escolher-data";
import { diasDesde } from "@/src/components/cliente/cliente-jornada-ui";
import { ClienteMatrizTrilhas } from "@/src/components/cliente/cliente-matriz-trilhas";
import { ClienteSolicitacoes } from "@/src/components/cliente/cliente-solicitacoes";
import { Contagem } from "@/src/components/cliente/cliente-motion";
import { SITUACAO_META, pesquisasDaUnidade, situacaoDaPesquisa, type PesquisaSituacao } from "@/src/components/cliente/cliente-status";
import { ClienteUnidadeDetalhe, type DetalheAba } from "@/src/components/cliente/cliente-unidade-detalhe";
import { ClienteMobileHome, type ResumoGrupo } from "@/src/components/cliente/mobile/cliente-mobile-home";
import { ClienteMobileUnidade } from "@/src/components/cliente/mobile/cliente-mobile-unidade";
import { useIsMobile } from "@/src/components/cliente/use-mobile";
import { FAIXAS, type Faixa } from "@/src/components/cliente/cliente-faixas";
import { Ajuda } from "@/src/components/ui/ajuda";
import { Card, CardContent } from "@/src/components/ui/card";
import { normalizeText } from "@/src/core/utils/normalize";
import { esquecerGrupo, lembrarGrupo } from "@/src/lib/ultimo-grupo";
import type { ClienteAtividadeTipo, ClientePainel, ClienteSolicitacao, ClienteUnidade } from "@/src/types/cliente";


// Abas do celular: a home mobile ainda segue a situação da pesquisa.
type Aba = "em_coleta" | "em_analise" | "finalizada" | "todas";
const ABAS: Array<{ id: Aba; label: string; situacoes: PesquisaSituacao[] | null }> = [
  { id: "em_coleta", label: "Em coleta", situacoes: ["precisa_respostas", "minimo_atingido"] },
  { id: "em_analise", label: "Em análise", situacoes: ["em_analise"] },
  { id: "finalizada", label: "Finalizadas", situacoes: ["concluida"] },
  { id: "todas", label: "Todas", situacoes: null },
];

type UnidadeComPesquisa = { unidade: ClienteUnidade; situacao: PesquisaSituacao; percentual: number };

function faixaDe(unidade: ClienteUnidade): Faixa | null {
  const quorum = pesquisasDaUnidade(unidade)[0]?.pesquisa.quorum;
  if (!quorum) return null;
  if (quorum.atingido) return "atingiu";
  if (quorum.percentual >= 70) return "70";
  if (quorum.percentual >= 40) return "40";
  return "0";
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Falha ao carregar (${response.status}).`);
  return payload;
}

// Painéis já baixados nesta aba, por grupo. Sobrevive a sair e voltar da rota (o módulo continua vivo).
const painelEmMemoria = new Map<string, { painel: ClientePainel | null; buscadoEm: number }>();

// A Jornada atualiza a projeção do grupo a cada evento; um painel mais velho que isso é rebaixado.
const VALIDADE_MS = 30_000;

// Pré-visualização interna: enquanto não existe login do BR NET, quem é da BR MED informa
// o grupo aqui. Sai quando o grupo passar a vir da sessão. O operacional chega aqui pelo
// "ver como cliente" e tem o caminho de volta ao painel dele.
function PreviewBar({
  grupo,
  operador,
  onChange,
}: {
  grupo: string | null;
  operador: boolean;
  onChange: (grupo: string) => void;
}) {
  const [valor, setValor] = useState(grupo ?? "");
  // Sem grupo não há o que mostrar: abre direto no campo.
  const [aberta, setAberta] = useState(!grupo);
  useEffect(() => setValor(grupo ?? ""), [grupo]);
  useEffect(() => setAberta(!grupo), [grupo]);
  const titulo = operador ? "Vendo como cliente" : "Pré-visualização interna";

  // Flutua no canto (o botão de ajuda fica à direita) para não empurrar os blocos da página:
  // o layout fica idêntico ao que o cliente vê.
  if (!aberta) {
    return (
      <button
        type="button"
        onClick={() => setAberta(true)}
        title={`${titulo}: o cliente verá apenas o próprio grupo.`}
        className="fixed bottom-4 left-4 z-[55] inline-flex h-9 max-w-[calc(100vw-6rem)] items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50/95 px-3 text-xs font-semibold text-amber-900 shadow-md backdrop-blur transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <Eye className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {titulo}
          {grupo ? ` · ${grupo}` : ""}
        </span>
      </button>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valor.trim()) onChange(valor.trim());
      }}
      className="fixed bottom-4 left-4 z-[55] flex w-[min(20rem,calc(100vw-6rem))] flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 shadow-lg"
    >
      <div className="flex items-center gap-1.5">
        <Eye className="h-3.5 w-3.5 shrink-0" />
        <span className="font-semibold">{titulo}</span>
        {grupo ? (
          <button
            type="button"
            onClick={() => setAberta(false)}
            aria-label="Recolher"
            className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <p className="text-amber-800/80">O cliente verá apenas o próprio grupo.</p>
      <label className="flex flex-col gap-1">
        <span className="text-amber-800/80">Ver como grupo</span>
        <input
          value={valor}
          onChange={(event) => setValor(event.target.value)}
          placeholder="id do grupo no BR NET"
          className="h-8 w-full min-w-0 rounded-md border border-amber-300 bg-white px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        />
      </label>
      {operador ? (
        <Link
          href="/operacional"
          className="inline-flex items-center gap-1 self-start rounded-md border border-amber-300 bg-white px-2 py-1 font-semibold hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Painel operacional
        </Link>
      ) : null}
    </form>
  );
}

// Faixa do BR NET no topo: marca à esquerda, saída clara para o produto de origem à direita.
export function ClienteTopbar({ usuario }: { usuario?: string }) {
  return (
    <header data-topbar className="sticky top-0 z-50 flex h-14 items-center gap-7 bg-[#273b4b] px-4 text-white shadow-[0_1px_0_rgba(0,0,0,0.2)] sm:px-5">
      <img src="/marca-br-med-branco.png" alt="BR MED Saúde Corporativa" width={220} height={41} className="h-[1.375rem] w-auto" />
      {/* Atalhos do BR NET, como no protótipo: só a partir de telas largas. */}
      <nav aria-label="Menu do BR NET" className="hidden items-center gap-5 text-[0.8125rem] font-medium lg:flex">
        {["Menu", "eSocial"].map((item) => (
          <span key={item} className="inline-flex items-center gap-0.5 whitespace-nowrap opacity-90">
            {item}
            <ChevronDown className="h-3 w-3" />
          </span>
        ))}
        <span className="whitespace-nowrap opacity-90">Portal de Serviços</span>
      </nav>
      <div className="ml-auto flex items-center gap-3.5">
        {usuario ? (
          <span className="hidden whitespace-nowrap text-[0.8125rem] opacity-90 md:inline">Representante MED de Grupo :: {usuario}</span>
        ) : null}
        <a
          href={process.env.NEXT_PUBLIC_BRNET_URL ?? "/"}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/75 px-3 py-1.5 text-[0.8125rem] font-medium transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar
        </a>
        <span className="hidden h-8 w-px bg-white/35 sm:block" aria-hidden="true" />
        <GuiaBotao />
        <AjudaLink />
      </div>
    </header>
  );
}

// `nome` é o que aparece; `grupo` é o id do BR NET que segue para a solicitação.
function ClienteTitulo({
  grupo,
  nome,
  solicitacoes,
}: {
  grupo: string | null;
  nome: string | null;
  solicitacoes: ClienteSolicitacao[];
}) {
  return (
    <div className="mb-1 mt-1 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-medium leading-tight tracking-[-0.02em] text-[#193B4F] dark:text-foreground sm:text-[1.625rem]">
          Gestor de Riscos Psicossociais
        </h1>
        <p className="mt-1 truncate text-[14px] text-[#767A7B] dark:text-muted-foreground">{nome ?? " "}</p>
      </div>
      <div className="flex items-center gap-2">
        <ClienteSolicitacoes solicitacoes={solicitacoes} />
        <Link
          href={grupo ? `/solicitar?grupo=${encodeURIComponent(grupo)}` : "/solicitar"}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" />
          Solicitar avaliação
        </Link>
      </div>
    </div>
  );
}

// Os três números do topo: quantas unidades, quantas começaram e quantas estão em andamento.
const numero = new Intl.NumberFormat("pt-BR");

// Números do topo: quanto do contrato já foi entregue, o que depende do cliente (com a pendência
// mais antiga) e como estão as demais. O total de unidades aparece no "de N" das entregues.
function ResumoAvaliacoes({
  unidades,
  solicitacoes,
  loading,
}: {
  unidades: ClienteUnidade[];
  solicitacoes: ClienteSolicitacao[];
  loading: boolean;
}) {
  // Solicitação aguardando a BR MED já conta como unidade não iniciada; a unidade que já está na
  // jornada (nova avaliação dela) não entra duas vezes, e recusada não conta.
  const naJornada = new Set(unidades.map((unidade) => unidade.nome));
  const aguardando = solicitacoes.filter((item) => item.status === "aguardando_brmed" && !naJornada.has(item.unidade)).length;
  const total = unidades.length + aguardando;
  const conta = (situacao: ClienteUnidade["jornada"]["situacao"]) => unidades.filter((unidade) => unidade.jornada.situacao === situacao).length;
  const entregues = conta("concluida");
  const comVoce = conta("aguardando_cliente");
  const comBrmed = conta("com_brmed");
  const iniciadas = unidades.length - conta("nao_iniciada");
  const pendencias = unidades.flatMap((unidade) => unidade.jornada.atividades.map((atividade) => ({ unidade, atividade })));
  const comPendencia = new Set(pendencias.map((item) => item.unidade.id)).size;
  const maisAntiga = pendencias
    .filter((item) => item.atividade.desde)
    .sort((a, b) => String(a.atividade.desde).localeCompare(String(b.atividade.desde)))[0];
  const diasMaisAntiga = maisAntiga ? diasDesde(maisAntiga.atividade.desde) : null;
  const percentualEntregue = total > 0 ? Math.round((entregues / total) * 100) : 0;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <BigNumber
        rotulo="AEPs entregues"
        ajuda="Unidades com a AEP apresentada e entregue, sobre todas as solicitações (inclui as que aguardam a BR MED)."
        loading={loading}
        valor={entregues}
        destaque={`${percentualEntregue}% das solicitações`}
        corDestaque="#007891"
        detalhe={`de ${numero.format(total)} ${total === 1 ? "unidade" : "unidades"}`}
      />
      <BigNumber
        rotulo="Pendências suas"
        ajuda="Ações que dependem de você agora: escolher datas, engajar a equipe no questionário. Conta cada ação, e a mais antiga diz há quanto tempo ela espera."
        loading={loading}
        valor={pendencias.length}
        destaque={
          maisAntiga && diasMaisAntiga !== null
            ? `A mais antiga há ${numero.format(diasMaisAntiga)} ${diasMaisAntiga === 1 ? "dia" : "dias"}`
            : "Nada depende de você agora"
        }
        corDestaque={maisAntiga ? "#00807C" : undefined}
        detalhe={maisAntiga ? maisAntiga.unidade.nome : `em ${comPendencia} ${comPendencia === 1 ? "unidade" : "unidades"}`}
      />
      <BigNumber
        rotulo="Unidades iniciadas"
        ajuda="Unidades cuja avaliação já começou (visita ou questionário), sobre todas as unidades do contrato."
        loading={loading}
        valor={iniciadas}
        destaque={`de ${numero.format(total)}`}
        detalhe={`${total - iniciadas} ainda não ${total - iniciadas === 1 ? "iniciada" : "iniciadas"}${aguardando > 0 ? ` · ${aguardando} aguardando a BR MED` : ""}`}
      />
      <BigNumber
        rotulo="Em andamento"
        ajuda="Unidades com a avaliação em curso, separadas por quem está com a próxima ação: você ou a BR MED."
        loading={loading}
        valor={comVoce + comBrmed}
        destaque={`${comVoce} com você · ${comBrmed} com a BR MED`}
        detalhe={comVoce + comBrmed === 1 ? "unidade" : "unidades"}
      />
    </div>
  );
}

// Big number no padrão dos dashboards da BR MED: rótulo pequeno com o "?" de como é calculado, o
// número grande e duas linhas curtas (o destaque, que pode ter cor, e o detalhe em cinza).
function BigNumber({
  rotulo,
  ajuda,
  loading,
  valor,
  destaque,
  corDestaque,
  detalhe,
}: {
  rotulo: string;
  ajuda: string;
  loading: boolean;
  valor: number;
  destaque: string;
  corDestaque?: string;
  detalhe: string;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#DFE0E2] bg-white px-[22px] pb-[22px] pt-5 dark:border-border dark:bg-card">
      <div className="flex items-center gap-2">
        <span className="text-[13px] text-[#767A7B] dark:text-muted-foreground">{rotulo}</span>
        <Ajuda rotulo={`Como "${rotulo}" é calculado`} texto={ajuda} />
      </div>
      {loading ? (
        <div className="space-y-2">
          <div className="h-9 w-20 animate-pulse rounded bg-muted" />
          <div className="h-3 w-32 animate-pulse rounded bg-muted" />
        </div>
      ) : (
        <div className="flex min-w-0 flex-col items-start gap-2">
          <div className="whitespace-nowrap text-[36px] font-medium leading-none tracking-[-0.025em] text-[#193B4F] tabular-nums dark:text-foreground">
            <Contagem valor={valor} />
          </div>
          <div className="max-w-full truncate text-[13px] font-medium" style={{ color: corDestaque }} title={destaque}>
            {destaque}
          </div>
          <div className="max-w-full truncate text-[12.5px] text-[#767A7B] dark:text-muted-foreground" title={detalhe}>
            {detalhe}
          </div>
        </div>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="h-11 border-b border-border bg-muted/50" />
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-6 border-b border-border/70 px-5 py-4">
          <div className="w-1/4 space-y-2">
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-4 w-1/6 animate-pulse rounded bg-muted" />
          <div className="h-2 flex-1 animate-pulse rounded-full bg-muted" />
          <div className="h-4 w-14 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </Card>
  );
}

function resumoDoGrupo(itens: UnidadeComPesquisa[]): ResumoGrupo {
  const quoruns = itens
    .map(({ unidade }) => pesquisasDaUnidade(unidade)[0]?.pesquisa.quorum ?? null)
    .filter((quorum): quorum is NonNullable<typeof quorum> => Boolean(quorum));
  return {
    respostas: quoruns.reduce((acc, quorum) => acc + quorum.totalRespostas, 0),
    convidados: quoruns.reduce((acc, quorum) => acc + quorum.totalColaboradores, 0),
    comMinimo: quoruns.filter((quorum) => quorum.atingido).length,
    comQuorum: quoruns.length,
    concluidas: itens.filter((item) => item.situacao === "concluida").length,
    total: itens.length,
  };
}

// A URL acompanha a demanda aberta (`?protocolo=<id da demanda>`), para o link abrir direto nela.
function urlDoPainel(grupo: string | null, protocolo: string | null) {
  const params = new URLSearchParams();
  if (grupo) params.set("grupo", grupo);
  if (protocolo) params.set("protocolo", protocolo);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export default function ClientePageClient({
  initialGrupo,
  initialProtocolo,
  initialAba,
  usuario,
  operador = false,
}: {
  initialGrupo?: string;
  initialProtocolo?: string;
  initialAba?: DetalheAba;
  usuario?: string;
  operador?: boolean;
}) {
  const router = useRouter();
  const [grupo, setGrupo] = useState<string | null>(initialGrupo ?? null);
  const [painel, setPainel] = useState<ClientePainel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("todas");
  const [faixas, setFaixas] = useState<Faixa[]>([]);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<ClienteUnidade | null>(null);
  const [abaDetalhe, setAbaDetalhe] = useState<DetalheAba>("geral");
  const [escolhendo, setEscolhendo] = useState<{ unidade: ClienteUnidade; tipo: "visita" | "apresentacao" } | null>(null);
  // Sobe depois de uma ação do cliente (data escolhida): baixa o painel de novo sem limpar a tela.
  const [recarga, setRecarga] = useState(0);
  const buscaAplicada = useDeferredValue(busca);
  // Demanda pedida na URL, aberta assim que o painel do grupo dela chegar.
  const protocoloPendente = useRef(initialProtocolo ?? null);
  // Voltar a um grupo já visto mostra o que está na memória na hora e rebaixa se estiver velho.
  // O seletor do painel operacional volta para o último grupo visto.
  useEffect(() => {
    if (operador && grupo) lembrarGrupo(grupo);
  }, [operador, grupo]);

  useEffect(() => {
    if (!grupo) {
      setPainel(null);
      setLoading(false);
      return;
    }
    let cancelado = false;
    const guardado = painelEmMemoria.get(grupo);

    const aplicar = (dados: { painel: ClientePainel | null }) => {
      if (cancelado) return;
      if (!dados.painel) esquecerGrupo(grupo);
      setPainel(dados.painel);
      setError(null);
      setLoading(false);
    };
    const baixar = async () => {
      const dados = await fetchJson<{ painel: ClientePainel | null }>(`/api/painel?grupo=${encodeURIComponent(grupo)}`);
      painelEmMemoria.set(grupo, { ...dados, buscadoEm: Date.now() });
      aplicar(dados);
    };
    const falhar = (err: Error) => {
      if (cancelado) return;
      setError(err.message);
      setLoading(false);
    };

    if (guardado) {
      aplicar(guardado);
      if (recarga > 0 || Date.now() - guardado.buscadoEm > VALIDADE_MS) baixar().catch(() => undefined);
    } else {
      setLoading(true);
      baixar().catch(falhar);
    }
    return () => {
      cancelado = true;
    };
  }, [grupo, recarga]);

  const trocarGrupo = useCallback(
    (proximo: string) => {
      setGrupo(proximo);
      setAba("todas");
      setFaixas([]);
      setBusca("");
      setAberta(null);
      router.replace(urlDoPainel(proximo, null), { scroll: false });
    },
    [router],
  );

  const unidades = useMemo(() => painel?.unidades ?? [], [painel]);

  // Celular: quem precisa de respostas vem primeiro, e dentro disso quem está mais longe do mínimo.
  const itens = useMemo<UnidadeComPesquisa[]>(() => {
    const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
    return unidades
      .map((unidade) => {
        const pesquisa = pesquisasDaUnidade(unidade)[0]?.pesquisa ?? null;
        return { unidade, situacao: situacaoDaPesquisa(pesquisa), percentual: pesquisa?.quorum?.percentual ?? 0 };
      })
      .sort(
        (a, b) =>
          SITUACAO_META[a.situacao].ordem - SITUACAO_META[b.situacao].ordem ||
          a.percentual - b.percentual ||
          collator.compare(a.unidade.nome, b.unidade.nome),
      );
  }, [unidades]);

  const termo = normalizeText(buscaAplicada);
  // A busca do topo vale para a página inteira (matriz e pendências); os números do topo seguem o grupo todo.
  const unidadesBuscadas = useMemo(
    () => (termo ? unidades.filter((unidade) => normalizeText(unidade.nome).includes(termo)) : unidades),
    [unidades, termo],
  );
  const abrir = useCallback((unidade: ClienteUnidade, abaInicial: DetalheAba = "geral") => {
    setAbaDetalhe(abaInicial);
    setAberta(unidade);
    window.history.replaceState(null, "", urlDoPainel(grupo, unidade.id));
  }, [grupo]);

  useEffect(() => {
    const protocolo = protocoloPendente.current;
    if (!protocolo || !painel) return;
    protocoloPendente.current = null;
    const unidade = painel.unidades.find((item) => item.id === protocolo);
    if (unidade) abrir(unidade, initialAba);
    else window.history.replaceState(null, "", urlDoPainel(grupo, null));
  }, [painel, grupo, abrir, initialAba]);

  // O botão da atividade resolve ali mesmo: data em modal, lembrete na aba de participantes.
  const agir = useCallback(
    (unidade: ClienteUnidade, tipo: ClienteAtividadeTipo) => {
      if (tipo === "questionario") abrir(unidade, "participantes");
      else setEscolhendo({ unidade, tipo });
    },
    [abrir],
  );

  const fecharDetalhe = useCallback(() => {
    setAberta(null);
    window.history.replaceState(null, "", urlDoPainel(grupo, null));
  }, [grupo]);
  const fecharEscolha = useCallback(() => setEscolhendo(null), []);
  const isMobile = useIsMobile();

  // Celular: desenho próprio (não o desktop espremido). Mesmos dados.
  if (isMobile) {
    const situacoesMobile = ABAS.find((item) => item.id === aba)?.situacoes ?? null;
    const contagemMobile = Object.fromEntries(
      ABAS.map((item) => [item.id, item.situacoes ? itens.filter((i) => item.situacoes?.includes(i.situacao)).length : itens.length]),
    ) as Record<Aba, number>;
    const contagemFaixas = { atingiu: 0, "70": 0, "40": 0, "0": 0 } as Record<Faixa, number>;
    for (const item of itens) {
      const faixa = faixaDe(item.unidade);
      if (faixa && (!situacoesMobile || situacoesMobile.includes(item.situacao))) contagemFaixas[faixa] += 1;
    }
    const visiveisMobile = itens
      .filter(
        (item) =>
          (!situacoesMobile || situacoesMobile.includes(item.situacao)) &&
          (faixas.length === 0 || faixas.includes(faixaDe(item.unidade) as Faixa)) &&
          (!termo || normalizeText(item.unidade.nome).includes(termo)),
      )
      .map((item) => item.unidade);
    return (
      <>
        <PreviewBar grupo={grupo} operador={operador} onChange={trocarGrupo} />
        <ClienteMobileHome
          grupo={painel?.grupo ?? grupo}
          loading={loading}
          erro={error}
          resumo={resumoDoGrupo(itens)}
          abas={ABAS.map((item) => ({ id: item.id, label: item.label, contagem: contagemMobile[item.id] }))}
          aba={aba}
          onAba={(id) => setAba(id as Aba)}
          faixas={FAIXAS.map((item) => ({ ...item, contagem: contagemFaixas[item.id] }))}
          faixa={faixas.length === 1 ? faixas[0] : null}
          onFaixa={(id) => setFaixas(id ? [id as Faixa] : [])}
          busca={busca}
          onBusca={setBusca}
          unidades={visiveisMobile}
          onOpen={(unidade) => abrir(unidade)}
        />
        <ClienteMobileUnidade unidade={aberta} grupo={painel?.grupo ?? ""} onClose={fecharDetalhe} />
      </>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <ClienteTopbar usuario={usuario} />
      <PreviewBar grupo={grupo} operador={operador} onChange={trocarGrupo} />
      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[87.5rem] flex-col gap-5">
          <ClienteTitulo grupo={grupo} nome={painel?.grupo ?? grupo} solicitacoes={loading ? [] : painel?.solicitacoes ?? []} />

          {error ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-semibold">Não foi possível carregar suas avaliações.</p>
                <p className="mt-1 text-xs text-muted-foreground">{error}</p>
              </CardContent>
            </Card>
          ) : !loading && !painel ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-semibold">
                  {grupo ? `Nenhuma avaliação encontrada para o grupo ${grupo}.` : "Informe o grupo para ver as avaliações."}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {grupo ? "O grupo ainda não tem demandas na Jornada." : "Use o campo de pré-visualização no canto da tela."}
                </p>
                {operador ? (
                  <Link href="/operacional" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
                    Escolher um grupo no painel operacional
                  </Link>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <>
              <ResumoAvaliacoes unidades={unidades} solicitacoes={painel?.solicitacoes ?? []} loading={loading} />

              {loading ? <ListSkeleton /> : (
                <ClienteMatrizTrilhas
                  unidades={unidadesBuscadas}
                  busca={<CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar unidade" />}
                  onOpen={(unidade) => abrir(unidade)}
                />
              )}

              {loading ? null : <ClientePendencias unidades={unidadesBuscadas} onAgir={agir} />}
            </>
          )}
        </div>
      </div>

      <ClienteUnidadeDetalhe
        unidade={aberta}
        grupo={painel?.grupo ?? ""}
        abaInicial={abaDetalhe}
        onEscolherData={(unidade, tipo) => setEscolhendo({ unidade, tipo })}
        onClose={fecharDetalhe}
      />
      <ClienteEscolherData
        unidade={escolhendo?.unidade ?? null}
        tipo={escolhendo?.tipo ?? "visita"}
        onClose={fecharEscolha}
        // A Jornada remonta a home logo depois do evento (relay e worker); espera ela antes de baixar.
        onEscolhida={() => window.setTimeout(() => setRecarga((atual) => atual + 1), 1500)}
      />
    </main>
  );
}
