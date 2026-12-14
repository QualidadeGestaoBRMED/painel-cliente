"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { ArrowLeft, FileText, Settings } from "lucide-react";

import { LogoutButton } from "@/src/modulos/acesso/tela/logout-button";
import { GuiaBotao } from "@/src/modulos/painel/tela/cliente-ajuda";
import type { Funcionalidade } from "@/src/modulos/acesso/funcionalidades";
import { ClientePendencias } from "@/src/modulos/painel/tela/cliente-atividades";
import { CampoBusca } from "@/src/modulos/painel/tela/cliente-busca";
import { diasDesde } from "@/src/modulos/painel/tela/cliente-jornada-ui";
import { ClienteMatrizTrilhas } from "@/src/modulos/painel/tela/cliente-matriz-trilhas";
import { ClienteNotificacoes } from "@/src/modulos/painel/tela/cliente-notificacoes";
import { GrupoSeletorTopo } from "@/src/modulos/painel/tela/grupo-seletor-topo";
import { ClienteInformativoGrupo } from "@/src/modulos/painel/tela/cliente-informativo-grupo";
import { Contagem } from "@/src/modulos/painel/tela/cliente-motion";
import { SITUACAO_META, pesquisasDaUnidade, situacaoDaPesquisa, type PesquisaSituacao } from "@/src/modulos/painel/tela/cliente-status";
import { ClienteUnidadeDetalhe, type DetalheAba } from "@/src/modulos/painel/tela/cliente-unidade-detalhe";
import { ClienteMobileHome, type ResumoGrupo } from "@/src/modulos/painel/tela/mobile/cliente-mobile-home";
import { ClienteMobileUnidade } from "@/src/modulos/painel/tela/mobile/cliente-mobile-unidade";
import { useIsMobile } from "@/src/modulos/painel/tela/use-mobile";
import { FAIXAS, type Faixa } from "@/src/modulos/painel/tela/cliente-faixas";
import { Ajuda } from "@/src/compartilhado/ui/ajuda";
import { Card, CardContent } from "@/src/compartilhado/ui/card";
import { normalizeText } from "@/src/compartilhado/normalize";
import type { ClienteAtividadeTipo, ClientePainel, ClienteUnidade } from "@/src/modulos/painel/tipos";
import { env } from "@/src/config";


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

type GrupoDoEmail = { id: string; nome: string };
// `funcionalidades`: o que o perfil do e-mail neste grupo vê (Regras do sistema).
type RespostaPainel = { grupos: GrupoDoEmail[]; grupoId?: string; painel: ClientePainel | null; funcionalidades?: Funcionalidade[] };

// Painéis já baixados nesta aba, por grupo. Sobrevive a sair e voltar da rota (o módulo continua vivo).
const painelEmMemoria = new Map<string, RespostaPainel & { buscadoEm: number }>();

// O snapshot do Pipefy é regravado a cada 30 minutos; um painel mais velho que isso é rebaixado.
const VALIDADE_MS = 5 * 60_000;

// Quem tem acesso a mais de um grupo escolhe qual ver: o cliente, ao lado do título; a equipe BR MED,
// no topo (GrupoSeletorTopo).
function GrupoSeletor({ grupos, grupoId, onChange }: { grupos: GrupoDoEmail[]; grupoId: string | null; onChange: (id: string) => void }) {
  if (grupos.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-[13px] text-[#767A7B] dark:text-muted-foreground">
      Grupo
      <select
        value={grupoId ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {grupos.map((grupo) => (
          <option key={grupo.id} value={grupo.id}>
            {grupo.nome}
          </option>
        ))}
      </select>
    </label>
  );
}

// Faixa do topo no padrão do BR NET: marca à esquerda; à direita, volta ao BR NET (quando configurado), Admin, sino, guia, informativo e sair.
function ClienteTopbar({
  usuario,
  admin,
  grupoId,
  seletor,
  onAbrirUnidade,
  onInformativo,
}: {
  usuario?: string;
  admin: boolean;
  grupoId: string | null;
  seletor?: React.ReactNode;
  onAbrirUnidade: (unidadeId: string) => void;
  // Abre o informativo executivo do grupo; sem painel carregado, o botão não aparece.
  onInformativo?: () => void;
}) {
  return (
    <header data-topbar className="sticky top-0 z-50 flex h-14 items-center gap-7 bg-[#273b4b] px-4 text-white shadow-[0_1px_0_rgba(0,0,0,0.2)] sm:px-5">
      <img src="/marca-br-med-branco.png" alt="BR MED Saúde Corporativa" width={220} height={41} className="h-[1.375rem] w-auto" />
      {seletor}
      <div className="ml-auto flex items-center gap-3.5">
        {usuario ? (
          <span className="hidden whitespace-nowrap text-[0.8125rem] opacity-90 md:inline">Representante MED de Grupo :: {usuario}</span>
        ) : null}
        {env.brnetUrl() ? (
          <a
            href={env.brnetUrl()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/75 px-3 py-1.5 text-[0.8125rem] font-medium transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao BR NET
          </a>
        ) : null}
        <span className="hidden h-8 w-px bg-white/35 sm:block" aria-hidden="true" />
        {admin ? (
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-[0.8125rem] font-medium transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Settings className="h-3.5 w-3.5" />
            Admin
          </Link>
        ) : null}
        <ClienteNotificacoes grupoId={grupoId} onAbrirUnidade={onAbrirUnidade} />
        <GuiaBotao />
        {/* No lugar da antiga "Ajuda", com o mesmo destaque: o informativo executivo do grupo. */}
        {onInformativo ? (
          <button
            type="button"
            onClick={onInformativo}
            title="Informativo executivo do grupo, pronto para imprimir"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-[0.8125rem] font-bold text-[#273b4b] transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <FileText className="h-3.5 w-3.5" />
            Informativo
          </button>
        ) : null}
        <LogoutButton variant="topo" />
      </div>
    </header>
  );
}

function ClienteTitulo({ nome, seletor }: { nome: string | null; seletor: React.ReactNode }) {
  return (
    <div className="mb-1 mt-1 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-medium leading-tight tracking-[-0.02em] text-[#193B4F] dark:text-foreground sm:text-[1.625rem]">
          Gestor de Riscos Psicossociais
        </h1>
        <p className="mt-1 truncate text-[14px] text-[#767A7B] dark:text-muted-foreground">{nome ?? " "}</p>
      </div>
      {seletor}
    </div>
  );
}

// Os três números do topo: quantas unidades, quantas começaram e quantas estão em andamento.
const numero = new Intl.NumberFormat("pt-BR");

// Números do topo: quanto do contrato já foi entregue, o que depende do cliente (com a pendência
// mais antiga) e como estão as demais. O total de unidades aparece no "de N" das entregues.
function ResumoAvaliacoes({ unidades, loading }: { unidades: ClienteUnidade[]; loading: boolean }) {
  const total = unidades.length;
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
    <div data-tour="resumo" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <BigNumber
        rotulo="AEPs entregues"
        ajuda="Unidades com a AEP apresentada e entregue, sobre todas as unidades do contrato."
        loading={loading}
        valor={entregues}
        destaque={`${percentualEntregue}% das unidades`}
        corDestaque="#007891"
        detalhe={`de ${numero.format(total)} ${total === 1 ? "unidade" : "unidades"}`}
      />
      <BigNumber
        rotulo="Pendências suas"
        ajuda="Ações que dependem de você agora: combinar as datas com a BR MED, engajar a equipe no questionário. Conta cada ação, e a mais antiga diz há quanto tempo ela espera."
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
        detalhe={`${total - iniciadas} ainda não ${total - iniciadas === 1 ? "iniciada" : "iniciadas"}`}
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

// Para a equipe BR MED, a URL acompanha o grupo e a demanda aberta (`?protocolo=<id da demanda>`), para o
// link abrir direto nela. O cliente vê sempre "/": o id do grupo e o da demanda são internos.
function urlDoPainel(grupo: string | null, protocolo: string | null, admin: boolean) {
  if (!admin) return "/";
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
  admin,
}: {
  initialGrupo?: string;
  initialProtocolo?: string;
  initialAba?: DetalheAba;
  usuario?: string;
  admin: boolean;
}) {
  const router = useRouter();
  const [grupoId, setGrupoId] = useState<string | null>(initialGrupo ?? null);
  const [grupos, setGrupos] = useState<GrupoDoEmail[]>([]);
  const [painel, setPainel] = useState<ClientePainel | null>(null);
  const [funcionalidades, setFuncionalidades] = useState<Funcionalidade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("todas");
  const [faixas, setFaixas] = useState<Faixa[]>([]);
  const [busca, setBusca] = useState("");
  const [informativo, setInformativo] = useState(false);
  const [aberta, setAberta] = useState<ClienteUnidade | null>(null);
  const [abaDetalhe, setAbaDetalhe] = useState<DetalheAba>("geral");
  const buscaAplicada = useDeferredValue(busca);
  // Demanda pedida na URL (ou num aviso do sino), aberta assim que o painel do grupo chegar.
  const protocoloPendente = useRef(initialProtocolo ?? null);
  const [pedidoDeAbertura, setPedidoDeAbertura] = useState(0);

  // Sem grupo na URL, o servidor responde com o primeiro grupo do e-mail.
  useEffect(() => {
    let cancelado = false;
    const chave = grupoId ?? "";
    const guardado = painelEmMemoria.get(chave);

    const aplicar = (dados: RespostaPainel) => {
      if (cancelado) return;
      setGrupos(dados.grupos);
      setPainel(dados.painel);
      setFuncionalidades(dados.funcionalidades ?? []);
      if (!grupoId && dados.grupoId) setGrupoId(dados.grupoId);
      setError(null);
      setLoading(false);
    };
    const baixar = async () => {
      const dados = await fetchJson<RespostaPainel>(grupoId ? `/api/painel?grupo=${encodeURIComponent(grupoId)}` : "/api/painel");
      painelEmMemoria.set(chave, { ...dados, buscadoEm: Date.now() });
      if (dados.grupoId) painelEmMemoria.set(dados.grupoId, { ...dados, buscadoEm: Date.now() });
      aplicar(dados);
    };
    const falhar = (err: Error) => {
      if (cancelado) return;
      setError(err.message);
      setLoading(false);
    };

    if (guardado) {
      aplicar(guardado);
      if (Date.now() - guardado.buscadoEm > VALIDADE_MS) baixar().catch(() => undefined);
    } else {
      setLoading(true);
      baixar().catch(falhar);
    }
    return () => {
      cancelado = true;
    };
  }, [grupoId]);

  const trocarGrupo = useCallback(
    (proximo: string) => {
      setGrupoId(proximo);
      setAba("todas");
      setFaixas([]);
      setBusca("");
      setAberta(null);
      router.replace(urlDoPainel(proximo, null, admin), { scroll: false });
    },
    [router, admin],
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
  // Sem a funcionalidade, a aba Participantes não existe para este perfil: quem pedia por ela abre a visão geral.
  const verParticipantes = funcionalidades.includes("participantes");
  const abrir = useCallback(
    (unidade: ClienteUnidade, abaInicial: DetalheAba = "geral") => {
      setAbaDetalhe(abaInicial === "participantes" && !verParticipantes ? "geral" : abaInicial);
      setAberta(unidade);
      window.history.replaceState(null, "", urlDoPainel(grupoId, unidade.id, admin));
    },
    [grupoId, admin, verParticipantes],
  );

  useEffect(() => {
    const protocolo = protocoloPendente.current;
    if (!protocolo || !painel) return;
    protocoloPendente.current = null;
    const unidade = painel.unidades.find((item) => item.id === protocolo);
    if (unidade) abrir(unidade, initialAba);
    else window.history.replaceState(null, "", urlDoPainel(grupoId, null, admin));
  }, [painel, grupoId, abrir, initialAba, pedidoDeAbertura, admin]);

  // Cliente que chegou por um link com `?grupo=` ou `?protocolo=`: os valores já foram lidos (props
  // iniciais), então a barra de endereço volta a ser só "/".
  useEffect(() => {
    if (!admin && window.location.search) window.history.replaceState(null, "", "/");
  }, [admin]);

  const abrirPeloId = useCallback((unidadeId: string) => {
    protocoloPendente.current = unidadeId;
    setPedidoDeAbertura((atual) => atual + 1);
  }, []);

  // Questionário abre a aba de participantes; a visita abre a unidade (a data é combinada com a BR MED).
  const agir = useCallback(
    (unidade: ClienteUnidade, tipo: ClienteAtividadeTipo) => abrir(unidade, tipo === "questionario" ? "participantes" : "geral"),
    [abrir],
  );

  const fecharDetalhe = useCallback(() => {
    setAberta(null);
    window.history.replaceState(null, "", urlDoPainel(grupoId, null, admin));
  }, [grupoId, admin]);
  const isMobile = useIsMobile();
  const nomeDoGrupo = painel?.grupo ?? grupos.find((item) => item.id === grupoId)?.nome ?? null;
  const seletor = <GrupoSeletor grupos={grupos} grupoId={grupoId} onChange={trocarGrupo} />;
  // Equipe BR MED: o grupo se escolhe no topo, junto da marca.
  const seletorDoTopo = admin ? <GrupoSeletorTopo grupos={grupos} grupoId={grupoId} onChange={trocarGrupo} /> : null;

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
        <ClienteMobileHome
          grupo={nomeDoGrupo}
          seletor={seletor}
          notificacoes={<ClienteNotificacoes grupoId={grupoId} onAbrirUnidade={abrirPeloId} />}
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
        <ClienteMobileUnidade unidade={aberta} grupo={painel?.grupo ?? ""} verParticipantes={verParticipantes} onClose={fecharDetalhe} />
      </>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <ClienteTopbar
        usuario={usuario}
        admin={admin}
        grupoId={grupoId}
        seletor={seletorDoTopo}
        onAbrirUnidade={abrirPeloId}
        onInformativo={painel && unidades.length > 0 ? () => setInformativo(true) : undefined}
      />
      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[87.5rem] flex-col gap-5">
          <ClienteTitulo nome={nomeDoGrupo} seletor={admin ? null : seletor} />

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
                <p className="text-sm font-semibold">Nenhuma unidade liberada para o seu e-mail ainda.</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {admin ? "Cadastre um grupo na aba Admin para vê-lo aqui." : "Fale com o seu gestor de conta BR MED para liberar o acesso."}
                </p>
                {admin ? (
                  <Link href="/admin" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
                    Abrir a aba Admin
                  </Link>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <>
              <ResumoAvaliacoes unidades={unidades} loading={loading} />

              {loading ? <ListSkeleton /> : (
                <ClienteMatrizTrilhas
                  unidades={unidadesBuscadas}
                  busca={<CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar unidade" />}
                  onOpen={(unidade) => abrir(unidade)}
                />
              )}

              {loading ? null : <ClientePendencias unidades={unidadesBuscadas} verParticipantes={verParticipantes} onAgir={agir} />}
            </>
          )}
        </div>
      </div>

      <ClienteUnidadeDetalhe
        unidade={aberta}
        grupo={painel?.grupo ?? ""}
        abaInicial={abaDetalhe}
        verParticipantes={verParticipantes}
        onClose={fecharDetalhe}
      />
      {informativo && painel ? (
        <ClienteInformativoGrupo unidades={unidades} grupo={painel.grupo} onClose={() => setInformativo(false)} />
      ) : null}
    </main>
  );
}
