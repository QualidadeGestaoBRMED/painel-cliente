"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { Archive, CheckCircle2, Inbox, RefreshCw } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";
import { ClienteMatrizTrilhas, type MatrizGrupo } from "@/src/components/cliente/cliente-matriz-trilhas";
import { faseDe } from "@/src/components/operacional/fases";
import {
  FILTROS_VAZIOS,
  FaixaFases,
  OperacionalFiltros,
  filtrarUnidades,
  type Filtros,
  type Visao,
} from "@/src/components/operacional/operacional-filtros";
import { OperacionalKanban, type KanbanItem } from "@/src/components/operacional/operacional-kanban";
import {
  ArquivadasGaveta,
  ArquivarModal,
  ConcluidasGaveta,
  MenuAcoesUnidade,
  ReenvioLoteModal,
} from "@/src/components/operacional/operacional-acoes";
import { NovaSolicitacao } from "@/src/components/operacional/operacional-nova-solicitacao";
import { OperacionalSolicitacoes } from "@/src/components/operacional/operacional-solicitacoes";
import { OperacionalUnidade } from "@/src/components/operacional/operacional-unidade";
import { Card, CardContent } from "@/src/components/ui/card";
import { normalizeText } from "@/src/core/utils/normalize";
import { ultimoGrupo, urlVisaoCliente } from "@/src/lib/ultimo-grupo";
import { linkDaDemanda, linkDaSolicitacao } from "@/src/lib/links-operacional";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";
import type { OperacionalGrupo, OperacionalSolicitacao, OperacionalSolicitacaoStatus } from "@/src/types/operacional";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    detail?: string;
  };
  if (!response.ok) throw new Error(payload.error ?? payload.detail ?? `Falha ao carregar (${response.status}).`);
  return payload;
}

// Troca para a visão do cliente no último grupo aberto (ou na escolha de grupo, se nenhum).
function SeletorVisao() {
  const [destino, setDestino] = useState("/?visao=cliente");
  useEffect(() => setDestino(urlVisaoCliente(ultimoGrupo())), []);
  const base = "inline-flex h-7 items-center rounded px-3 text-xs font-semibold transition-colors";
  return (
    <nav aria-label="Visão" className="ml-2 inline-flex rounded-md bg-white/10 p-0.5">
      <span aria-current="page" className={cn(base, "bg-white text-[#273b4b]")}>
        Operacional
      </span>
      <Link href={destino} className={cn(base, "text-white/85 hover:bg-white/15 hover:text-white")}>
        Cliente
      </Link>
    </nav>
  );
}

function OperacionalTopbar({ usuario }: { usuario?: string }) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-4 bg-[#273b4b] px-4 text-white shadow-[0_1px_0_rgba(0,0,0,0.2)] sm:px-5">
      <img src="/marca-br-med-branco.png" alt="BR MED Saúde Corporativa" width={220} height={41} className="h-[1.375rem] w-auto" />
      <span className="hidden h-6 w-px bg-white/35 sm:block" aria-hidden="true" />
      <span className="hidden text-[0.8125rem] font-semibold sm:inline">Operacional NR-01</span>
      <SeletorVisao />
      <div className="ml-auto flex items-center gap-3.5">
        {usuario ? <span className="hidden text-[0.8125rem] opacity-90 md:inline">{usuario}</span> : null}
        <LogoutButton variant="topo" />
      </div>
    </header>
  );
}

function ListSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="h-11 border-b border-border bg-muted/50" />
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-6 border-b border-border/70 px-5 py-4">
          <div className="h-4 w-1/5 animate-pulse rounded bg-muted" />
          <div className="h-8 flex-1 animate-pulse rounded-full bg-muted" />
        </div>
      ))}
    </Card>
  );
}

// A home do cliente, para todos os grupos e empresas de uma vez: as solicitações por grupo em cima
// e a matriz etapa por etapa agrupada por grupo. Abrir uma unidade mostra as visitas e as ações da ST.
const ORDEM_STATUS: OperacionalSolicitacaoStatus[] = ["sent", "accepted", "rejected"];

export default function OperacionalPageClient({
  usuario,
  filaAberta: filaInicial = false,
  demandaInicial,
  solicitacaoInicial,
}: {
  usuario?: string;
  filaAberta?: boolean;
  // Aberta por link: `/operacional/demandas/<id>` ou `/operacional/solicitacoes/<id>`.
  demandaInicial?: string;
  solicitacaoInicial?: string;
}) {
  const [grupos, setGrupos] = useState<OperacionalGrupo[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(true);
  const [erroGrupos, setErroGrupos] = useState<string | null>(null);
  const [status, setStatus] = useState<OperacionalSolicitacaoStatus>("sent");
  const [solicitacoes, setSolicitacoes] = useState<OperacionalSolicitacao[]>([]);
  const [carregandoSolicitacoes, setCarregandoSolicitacoes] = useState(true);
  const [erroSolicitacoes, setErroSolicitacoes] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [visao, setVisao] = useState<Visao>("matriz");
  const [concluidasAbertas, setConcluidasAbertas] = useState(false);
  // A visualização escolhida fica para a próxima visita (só neste navegador).
  useEffect(() => {
    try {
      if (localStorage.getItem("operacional-visao") === "kanban") setVisao("kanban");
    } catch {
      // sem armazenamento: começa na matriz
    }
  }, []);
  const trocarVisao = useCallback((proxima: Visao) => {
    setVisao(proxima);
    try {
      localStorage.setItem("operacional-visao", proxima);
    } catch {
      // sem armazenamento: vale só nesta visita
    }
  }, []);
  const [filaAberta, setFilaAberta] = useState(filaInicial);
  const [arquivadasAbertas, setArquivadasAbertas] = useState(false);
  const [arquivadas, setArquivadas] = useState<number | null>(null);
  // Ação escolhida no menu ⋮ de uma linha da matriz.
  const [acao, setAcao] = useState<{ tipo: "reenvio" | "arquivar"; unidade: ClienteUnidade; grupo: string } | null>(null);
  // Só o id: a unidade aberta sai sempre dos grupos recarregados, então o painel reflete cada ação.
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const termo = normalizeText(useDeferredValue(filtros.busca));
  // Demanda a pôr em foco quando os grupos chegarem (link aberto, ou "Ver demanda" na fila).
  const [alvo, setAlvo] = useState<string | null>(demandaInicial ?? null);
  // Solicitação em destaque na fila; `procurando` enquanto ela é buscada status a status.
  const [solicitacaoFoco, setSolicitacaoFoco] = useState<string | null>(solicitacaoInicial ?? null);
  const [procurando, setProcurando] = useState(Boolean(solicitacaoInicial));
  const [aviso, setAviso] = useState<string | null>(null);

  const carregarGrupos = useCallback(async () => {
    setCarregandoGrupos(true);
    try {
      const dados = await fetchJson<OperacionalGrupo[]>("/api/operacional/visao-geral");
      // Jornada antiga devolvia linhas resumidas, sem `jornada`; a matriz quebraria com elas.
      if (dados.some((grupo) => grupo.unidades.some((unidade) => !unidade.jornada))) {
        throw new Error("A Jornada respondeu num formato antigo: atualize o back (painel-nr01-cliente-back).");
      }
      setGrupos(dados);
      setErroGrupos(null);
      // A contagem do botão "Arquivadas" anda junto: arquivar e desarquivar recarregam os grupos.
      fetchJson<unknown[]>("/api/operacional/demandas/arquivadas")
        .then((lista) => setArquivadas(lista.length))
        .catch(() => setArquivadas(null));
    } catch (error) {
      setErroGrupos((error as Error).message);
    } finally {
      setCarregandoGrupos(false);
    }
  }, []);

  const carregarSolicitacoes = useCallback(async () => {
    setCarregandoSolicitacoes(true);
    try {
      setSolicitacoes(await fetchJson<OperacionalSolicitacao[]>(`/api/operacional/solicitacoes?status=${status}`));
      setErroSolicitacoes(null);
    } catch (error) {
      setErroSolicitacoes((error as Error).message);
    } finally {
      setCarregandoSolicitacoes(false);
    }
  }, [status]);

  useEffect(() => {
    carregarGrupos();
  }, [carregarGrupos]);

  useEffect(() => {
    carregarSolicitacoes();
  }, [carregarSolicitacoes]);

  // Decidir muda a fila e a home do grupo (a solicitação vira unidade ou some).
  const recarregar = useCallback(() => {
    carregarSolicitacoes();
    carregarGrupos();
  }, [carregarSolicitacoes, carregarGrupos]);

  // Os filtros valem para a página inteira. Na busca, grupo cujo nome bate traz todas as unidades
  // dele; senão, só as unidades que batem. Grupo e busca também filtram a fila de solicitações.
  const gruposDaMatriz = useMemo<MatrizGrupo[]>(
    () =>
      grupos
        .filter((grupo) => filtros.grupo === "todos" || grupo.id === filtros.grupo)
        .map((grupo) => ({
          id: grupo.id,
          nome: grupo.nome,
          unidades: filtrarUnidades(grupo, filtros, termo),
        }))
        .filter((grupo) => grupo.unidades.length > 0),
    [grupos, filtros, termo],
  );
  // Grupo, busca e entrega; a fase fica de fora (o kanban separa por ela e o filtro mostra as contagens).
  const recorte = useMemo<KanbanItem[]>(
    () =>
      grupos
        .filter((grupo) => filtros.grupo === "todos" || grupo.id === filtros.grupo)
        .flatMap((grupo) =>
          filtrarUnidades(grupo, filtros, termo, { semFase: true }).map((unidade) => ({ unidade, grupo: { id: grupo.id, nome: grupo.nome } })),
        ),
    [grupos, filtros, termo],
  );
  const contagemFases = useMemo(() => {
    const contagem: Record<string, number> = {};
    for (const item of recorte) contagem[faseDe(item.unidade)] = (contagem[faseDe(item.unidade)] ?? 0) + 1;
    return contagem;
  }, [recorte]);
  const concluidas = useMemo<KanbanItem[]>(
    () =>
      grupos.flatMap((grupo) =>
        grupo.unidades
          .filter((unidade) => faseDe(unidade) === "concluida")
          .map((unidade) => ({ unidade, grupo: { id: grupo.id, nome: grupo.nome } })),
      ),
    [grupos],
  );
  const solicitacoesBuscadas = useMemo(
    () =>
      solicitacoes.filter(
        (item) =>
          (filtros.grupo === "todos" || item.brnet_group_id === filtros.grupo) &&
          (!termo || normalizeText(`${item.group_name} ${item.unit_name} ${item.brnet_group_id}`).includes(termo)),
      ),
    [solicitacoes, filtros.grupo, termo],
  );
  const aguardando = grupos.reduce((total, grupo) => total + grupo.solicitacoesAguardando, 0);

  const abrir = useCallback((unidade: ClienteUnidade) => setAbertaId(unidade.id), []);
  const fecharDetalhe = useCallback(() => setAbertaId(null), []);
  // Link de uma demanda: abre o card dela, na matriz ou no kanban.
  useEffect(() => {
    if (!alvo || carregandoGrupos) return;
    const unidade = grupos.flatMap((grupo) => grupo.unidades).find((item) => item.id === alvo);
    setAlvo(null);
    if (!unidade) {
      setAviso("Demanda não encontrada no painel: ela pode ter sido arquivada.");
      return;
    }
    setAbertaId(unidade.id);
  }, [alvo, carregandoGrupos, grupos]);

  // Link de uma solicitação: procura nas aprovadas e recusadas se ela não estiver aguardando.
  useEffect(() => {
    if (!procurando || !solicitacaoFoco || carregandoSolicitacoes) return;
    if (solicitacoes.some((item) => item.id === solicitacaoFoco)) {
      setProcurando(false);
      return;
    }
    const proximo = ORDEM_STATUS[ORDEM_STATUS.indexOf(status) + 1];
    if (proximo && !erroSolicitacoes) {
      setStatus(proximo);
      return;
    }
    setProcurando(false);
    setSolicitacaoFoco(null);
    setAviso("Solicitação não encontrada.");
  }, [procurando, solicitacaoFoco, carregandoSolicitacoes, solicitacoes, status, erroSolicitacoes]);

  // A barra de endereço acompanha o que está aberto, para copiar e compartilhar.
  useEffect(() => {
    if (alvo || procurando) return;
    const caminho = abertaId ? linkDaDemanda(abertaId) : filaAberta && solicitacaoFoco ? linkDaSolicitacao(solicitacaoFoco) : "/operacional";
    if (window.location.pathname !== caminho) window.history.replaceState(null, "", caminho);
  }, [alvo, procurando, abertaId, filaAberta, solicitacaoFoco]);

  const aberta = useMemo(() => {
    for (const grupo of grupos) {
      const unidade = grupo.unidades.find((item) => item.id === abertaId);
      if (unidade) return { unidade, grupo };
    }
    return null;
  }, [grupos, abertaId]);
  const carregando = carregandoGrupos || carregandoSolicitacoes;

  // Menu ⋮ da demanda: na linha da matriz (com "Agendas", que abre a linha) e no card do kanban.
  const menuDaDemanda = (unidade: ClienteUnidade, onAgendas?: () => void) => {
    const grupo = grupos.find((g) => g.unidades.some((u) => u.id === unidade.id));
    return (
      <MenuAcoesUnidade
        unidade={unidade}
        participantesHref={`/?${new URLSearchParams({ grupo: grupo?.id ?? "", protocolo: unidade.id, aba: "participantes" })}`}
        onAgendas={onAgendas}
        onAcao={(tipo) => setAcao({ tipo, unidade, grupo: grupo?.nome ?? "" })}
      />
    );
  };

  return (
    <main className="min-h-screen bg-background">
      <OperacionalTopbar usuario={usuario} />
      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[87.5rem] flex-col gap-5">
          <div className="mb-1 mt-1 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold leading-tight tracking-tight sm:text-[1.625rem]">Gestor de Riscos Psicossociais</h1>
              <p className="mt-1 text-[0.9375rem] font-medium text-muted-foreground">Operacional · todos os grupos e empresas</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <NovaSolicitacao />
              <button
                type="button"
                onClick={() => setFilaAberta(true)}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted"
              >
                <Inbox className="h-4 w-4" />
                Solicitações
                {aguardando > 0 ? (
                  <span
                    className="rounded-full bg-[#00AFAA]/15 px-1.5 text-xs tabular-nums text-[#00807C]"
                    title={`${aguardando} aguardando decisão`}
                  >
                    {aguardando}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setConcluidasAbertas(true)}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted"
              >
                <CheckCircle2 className="h-4 w-4" />
                Concluídas
                {concluidas.length ? (
                  <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{concluidas.length}</span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setArquivadasAbertas(true)}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted"
              >
                <Archive className="h-4 w-4" />
                Arquivadas
                {arquivadas ? <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{arquivadas}</span> : null}
              </button>
              <button
                type="button"
                onClick={recarregar}
                disabled={carregando}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-60"
              >
                <RefreshCw className={cn("h-4 w-4", carregando && "animate-spin")} />
                Atualizar
              </button>
            </div>
          </div>

          {aviso ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <span className="flex-1">{aviso}</span>
              <button type="button" onClick={() => setAviso(null)} className="text-xs font-semibold hover:underline">
                Fechar
              </button>
            </div>
          ) : null}

          <OperacionalSolicitacoes
            aberta={filaAberta}
            onClose={() => {
              setFilaAberta(false);
              setSolicitacaoFoco(null);
            }}
            solicitacoes={solicitacoesBuscadas}
            status={status}
            onStatus={setStatus}
            carregando={carregandoSolicitacoes || procurando}
            erro={erroSolicitacoes}
            onDecidida={recarregar}
            destaque={solicitacaoFoco}
            onDestacar={setSolicitacaoFoco}
            onVerDemanda={(id) => {
              setFilaAberta(false);
              setSolicitacaoFoco(null);
              setAlvo(id);
            }}
          />

          {erroGrupos ? (
            <Card>
              <CardContent className="py-10 text-center">
                <p className="text-sm font-semibold">Não foi possível carregar as avaliações.</p>
                <p className="mt-1 text-xs text-muted-foreground">{erroGrupos}</p>
              </CardContent>
            </Card>
          ) : carregandoGrupos && grupos.length === 0 ? (
            <ListSkeleton />
          ) : (
            (() => {
              const filtrosBarra = <OperacionalFiltros filtros={filtros} onChange={setFiltros} grupos={grupos} visao={visao} onVisao={trocarVisao} />;
              const acoes = (unidade: ClienteUnidade) => menuDaDemanda(unidade, () => abrir(unidade));
              return visao === "kanban" ? (
                <OperacionalKanban itens={recorte} filtros={filtrosBarra} onOpen={abrir} />
              ) : (
                <ClienteMatrizTrilhas
                  grupos={gruposDaMatriz}
                  visao="operacional"
                  onOpen={abrir}
                  busca={filtrosBarra}
                  faixa={<FaixaFases valor={filtros.fase} onChange={(fase) => setFiltros({ ...filtros, fase })} contagem={contagemFases} />}
                  acoes={acoes}
                />
              );
            })()
          )}
        </div>
      </div>

      {/* Antes dos modais de ação: o reenvio e o arquivamento abrem por cima do card. */}
      <OperacionalUnidade
        unidade={aberta?.unidade ?? null}
        grupo={aberta?.grupo.nome ?? ""}
        grupoId={aberta?.grupo.id ?? ""}
        acoes={aberta ? menuDaDemanda(aberta.unidade) : undefined}
        onClose={fecharDetalhe}
        // A Jornada remonta a home do grupo logo depois do evento (relay e worker); espera ela antes de recarregar.
        onAlterada={() => window.setTimeout(carregarGrupos, 1500)}
      />
      {acao?.tipo === "reenvio" ? <ReenvioLoteModal unidade={acao.unidade} grupo={acao.grupo} onClose={() => setAcao(null)} /> : null}
      {acao?.tipo === "arquivar" ? (
        <ArquivarModal
          unidade={acao.unidade}
          grupo={acao.grupo}
          onClose={() => setAcao(null)}
          onFeito={() => {
            setAcao(null);
            // Arquivada pelo card aberto: o card fecha, a demanda sai do quadro.
            setAbertaId(null);
            // A Jornada remonta a home do grupo logo depois do evento; espera ela antes de recarregar.
            window.setTimeout(carregarGrupos, 1500);
          }}
        />
      ) : null}
      <ConcluidasGaveta aberta={concluidasAbertas} onClose={() => setConcluidasAbertas(false)} itens={concluidas} />
      <ArquivadasGaveta
        aberta={arquivadasAbertas}
        onClose={() => setArquivadasAbertas(false)}
        onAlterada={() => window.setTimeout(carregarGrupos, 1500)}
      />
    </main>
  );
}
