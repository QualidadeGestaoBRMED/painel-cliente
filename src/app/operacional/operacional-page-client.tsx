"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { ExternalLink, RefreshCw } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";
import { CampoBusca } from "@/src/components/cliente/cliente-busca";
import { ClienteEscolherData } from "@/src/components/cliente/cliente-escolher-data";
import { ClienteMatrizTrilhas, type MatrizGrupo } from "@/src/components/cliente/cliente-matriz-trilhas";
import { ClienteUnidadeDetalhe } from "@/src/components/cliente/cliente-unidade-detalhe";
import { OperacionalSolicitacoes } from "@/src/components/operacional/operacional-solicitacoes";
import { Card, CardContent } from "@/src/components/ui/card";
import { normalizeText } from "@/src/core/utils/normalize";
import { ultimoGrupo, urlVisaoCliente } from "@/src/lib/ultimo-grupo";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";
import type { OperacionalGrupo, OperacionalSolicitacao, OperacionalSolicitacaoStatus } from "@/src/types/operacional";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string; detail?: string };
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

// "Ver como cliente" no cabeçalho de cada grupo: abre a home dele exatamente como o cliente vê.
function VerComoCliente({ grupo }: { grupo: string }) {
  return (
    <Link
      href={`/?grupo=${encodeURIComponent(grupo)}`}
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-primary bg-card px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Ver como cliente
      <ExternalLink className="h-3.5 w-3.5" />
    </Link>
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
// e a matriz etapa por etapa agrupada por grupo. Abrir uma unidade mostra o mesmo detalhe do cliente.
export default function OperacionalPageClient({ usuario }: { usuario?: string }) {
  const [grupos, setGrupos] = useState<OperacionalGrupo[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(true);
  const [erroGrupos, setErroGrupos] = useState<string | null>(null);
  const [status, setStatus] = useState<OperacionalSolicitacaoStatus>("sent");
  const [solicitacoes, setSolicitacoes] = useState<OperacionalSolicitacao[]>([]);
  const [carregandoSolicitacoes, setCarregandoSolicitacoes] = useState(true);
  const [erroSolicitacoes, setErroSolicitacoes] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<{ unidade: ClienteUnidade; grupo: string } | null>(null);
  const [escolhendo, setEscolhendo] = useState<{ unidade: ClienteUnidade; tipo: "visita" | "apresentacao" } | null>(null);
  const termo = normalizeText(useDeferredValue(busca));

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

  // A busca vale para a página inteira. Grupo cujo nome bate traz todas as unidades dele;
  // senão, só as unidades que batem.
  const gruposDaMatriz = useMemo<MatrizGrupo[]>(
    () =>
      grupos
        .map((grupo) => ({
          id: grupo.id,
          nome: grupo.nome,
          acao: <VerComoCliente grupo={grupo.id} />,
          unidades:
            !termo || normalizeText(grupo.nome).includes(termo) || grupo.id.includes(termo)
              ? grupo.unidades
              : grupo.unidades.filter((unidade) => normalizeText(unidade.nome).includes(termo)),
        }))
        .filter((grupo) => grupo.unidades.length > 0),
    [grupos, termo],
  );
  const solicitacoesBuscadas = useMemo(
    () =>
      termo
        ? solicitacoes.filter((item) => normalizeText(`${item.group_name} ${item.unit_name} ${item.brnet_group_id}`).includes(termo))
        : solicitacoes,
    [solicitacoes, termo],
  );

  const abrir = useCallback(
    (unidade: ClienteUnidade) => {
      const grupo = grupos.find((item) => item.unidades.some((outra) => outra.id === unidade.id));
      setAberta({ unidade, grupo: grupo?.nome ?? "" });
    },
    [grupos],
  );
  const fecharDetalhe = useCallback(() => setAberta(null), []);
  const fecharEscolha = useCallback(() => setEscolhendo(null), []);
  const carregando = carregandoGrupos || carregandoSolicitacoes;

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

          <OperacionalSolicitacoes
            solicitacoes={solicitacoesBuscadas}
            status={status}
            onStatus={setStatus}
            carregando={carregandoSolicitacoes}
            erro={erroSolicitacoes}
            onDecidida={recarregar}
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
            <ClienteMatrizTrilhas
              grupos={gruposDaMatriz}
              visao="operacional"
              busca={<CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar grupo ou unidade" />}
              onOpen={abrir}
            />
          )}
        </div>
      </div>

      <ClienteUnidadeDetalhe
        unidade={aberta?.unidade ?? null}
        grupo={aberta?.grupo ?? ""}
        onEscolherData={(unidade, tipo) => setEscolhendo({ unidade, tipo })}
        onClose={fecharDetalhe}
      />
      <ClienteEscolherData unidade={escolhendo?.unidade ?? null} tipo={escolhendo?.tipo ?? "visita"} onClose={fecharEscolha} />
    </main>
  );
}
