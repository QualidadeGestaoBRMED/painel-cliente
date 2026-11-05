"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Archive, ArchiveRestore, CalendarDays, EllipsisVertical, Link2, Loader2, Send, Users, X } from "lucide-react";

import Link from "next/link";

import { dataHora } from "@/src/components/operacional/formato";
import { Button } from "@/src/components/ui/button";
import { linkDaDemanda } from "@/src/lib/links-operacional";
import { cn } from "@/src/lib/utils";
import type { ClienteUnidade } from "@/src/types/cliente";
import { formatDiaMes } from "@/src/core/services/cliente-jornada.service";

const CAMPO =
  "w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

async function chamar(url: string, init?: RequestInit): Promise<{ ok: true; dados: unknown } | { ok: false; erro: string }> {
  try {
    const response = await fetch(url, { cache: "no-store", ...init });
    const dados = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, dados };
    return { ok: false, erro: dados?.error ?? dados?.detail ?? `Falha (${response.status}).` };
  } catch {
    return { ok: false, erro: "A Jornada não respondeu." };
  }
}

function useEsc(ativo: boolean, onClose: () => void) {
  useEffect(() => {
    if (!ativo) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ativo, onClose]);
}

function Modal({ titulo, subtitulo, onClose, children }: { titulo: string; subtitulo: string; onClose: () => void; children: React.ReactNode }) {
  useEsc(true, onClose);
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-foreground/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="acao-titulo"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg animate-modal-pop flex-col overflow-hidden rounded-2xl bg-card shadow-xl motion-reduce:animate-none"
      >
        <header className="flex items-start gap-3 border-b border-border px-6 pb-4 pt-5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-muted-foreground">{subtitulo}</p>
            <h2 id="acao-titulo" className="font-display text-xl font-semibold">
              {titulo}
            </h2>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>
        {children}
      </div>
    </div>
  );
}

type Acao = "reenvio" | "arquivar";

// Menu ⋮ da linha da matriz no operacional: os mesmos itens e o mesmo desenho do menu da pesquisa no
// painel COPSOQ, mais as agendas e o arquivamento. Fica em posição fixa, calculada a partir do botão,
// porque a tabela tem rolagem própria e cortaria um menu posicionado dentro dela.
export function MenuAcoesUnidade({
  unidade,
  participantesHref,
  onAgendas,
  onAcao,
}: {
  unidade: ClienteUnidade;
  participantesHref: string;
  // Sem ele (no card aberto, que já mostra as agendas) o item some.
  onAgendas?: () => void;
  onAcao: (acao: Acao) => void;
}) {
  const [posicao, setPosicao] = useState<{ top: number; right: number } | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const fechar = useCallback(() => setPosicao(null), []);
  useEsc(Boolean(posicao), fechar);

  useEffect(() => {
    if (!posicao) return;
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [posicao, fechar]);

  const abrir = () => {
    const rect = botao.current?.getBoundingClientRect();
    if (!rect) return;
    setPosicao({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
  };

  const pesquisa = unidade.pesquisaEmColeta;
  const podeReenviar = Boolean(pesquisa?.coletaAberta && pesquisa.id);
  const item =
    "flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

  return (
    <>
      <button
        ref={botao}
        type="button"
        onClick={() => (posicao ? fechar() : abrir())}
        aria-haspopup="menu"
        aria-expanded={Boolean(posicao)}
        aria-label={`Ações de ${unidade.nome}`}
        title="Ações da demanda"
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          posicao && "border-primary bg-primary/10 text-primary",
        )}
      >
        <EllipsisVertical className="h-[1.125rem] w-[1.125rem]" />
      </button>
      {posicao ? (
        <>
          <div className="fixed inset-0 z-40" onClick={fechar} aria-hidden="true" />
          <div
            role="menu"
            className="fixed z-50 w-[200px] overflow-hidden rounded-md border border-border bg-popover py-1 shadow-[0px_8px_20px_rgba(25,59,79,0.15)]"
            style={{ top: posicao.top, right: posicao.right }}
          >
            <button
              type="button"
              role="menuitem"
              className={item}
              disabled={!podeReenviar}
              title={podeReenviar ? undefined : "Só com a coleta do questionário aberta"}
              onClick={() => {
                fechar();
                onAcao("reenvio");
              }}
            >
              <Send className="h-3.5 w-3.5 text-primary" />
              Reenvio em lote
            </button>
            <Link role="menuitem" href={participantesHref} className={item} onClick={fechar}>
              <Users className="h-3.5 w-3.5 text-primary" />
              Participantes
            </Link>
            {onAgendas ? (
              <button
                type="button"
                role="menuitem"
                className={item}
                onClick={() => {
                  fechar();
                  onAgendas();
                }}
              >
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                Agendas
              </button>
            ) : null}
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={() => {
                fechar();
                navigator.clipboard?.writeText(new URL(linkDaDemanda(unidade.id), window.location.origin).toString()).catch(() => undefined);
              }}
            >
              <Link2 className="h-3.5 w-3.5 text-primary" />
              Copiar link
            </button>
            <span className="my-1 block h-px bg-border" />
            <button
              type="button"
              role="menuitem"
              className={cn(item, "text-destructive")}
              onClick={() => {
                fechar();
                onAcao("arquivar");
              }}
            >
              <Archive className="h-3.5 w-3.5" />
              Arquivar demanda
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

type Elegibilidade =
  | { elegivel: false; descricao: string | null }
  | { elegivel: true; total: number; destinatarios: Array<{ nome: string; email: string }>; ultimoEnvioEm: string | null };

// Reenvio do questionário para todos que ainda não responderam. Consulta primeiro (quem recebe),
// e só dispara na confirmação.
export function ReenvioLoteModal({ unidade, grupo, onClose }: { unidade: ClienteUnidade; grupo: string; onClose: () => void }) {
  const avaliacao = unidade.pesquisaEmColeta?.id ?? "";
  const [consulta, setConsulta] = useState<Elegibilidade | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviados, setEnviados] = useState<number | null>(null);
  const url = `/api/operacional/campanhas/${encodeURIComponent(avaliacao)}/reenvio`;

  useEffect(() => {
    void chamar(url).then((resposta) => (resposta.ok ? setConsulta(resposta.dados as Elegibilidade) : setErro(resposta.erro)));
  }, [url]);

  const confirmar = async () => {
    setEnviando(true);
    setErro(null);
    const resposta = await chamar(url, { method: "POST" });
    setEnviando(false);
    if (resposta.ok) setEnviados(Number((resposta.dados as { enviados_para?: number }).enviados_para ?? 0));
    else setErro(resposta.erro);
  };

  return (
    <Modal titulo="Reenviar questionário em lote" subtitulo={`${grupo} · ${unidade.nome}`} onClose={onClose}>
      <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5 text-sm">
        {enviados !== null ? (
          <p className="rounded-md bg-[#E4F3EA] px-3 py-2 text-[#1E7A4A]">
            Questionário reenviado para {enviados} {enviados === 1 ? "participante" : "participantes"}.
          </p>
        ) : consulta === null && !erro ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Consultando quem ainda não respondeu
          </p>
        ) : consulta && !consulta.elegivel ? (
          <p className="text-muted-foreground">{consulta.descricao ?? "Esta pesquisa não aceita reenvio agora."}</p>
        ) : consulta?.elegivel ? (
          <>
            <p>
              <strong className="font-semibold">{consulta.total}</strong>{" "}
              {consulta.total === 1 ? "participante ainda não respondeu" : "participantes ainda não responderam"}.
              {consulta.ultimoEnvioEm ? <span className="text-muted-foreground"> Último envio em {dataHora(consulta.ultimoEnvioEm)}.</span> : null}
            </p>
            {consulta.total > 0 ? (
              <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {consulta.destinatarios.map((pessoa) => (
                  <li key={pessoa.email || pessoa.nome} className="px-3 py-2">
                    <span className="block truncate font-medium">{pessoa.nome}</span>
                    <span className="block truncate text-xs text-muted-foreground">{pessoa.email}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
        {erro ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{erro}</p> : null}
      </div>
      <footer className="flex justify-end gap-2 border-t border-border bg-muted/40 px-6 py-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          {enviados !== null ? "Fechar" : "Cancelar"}
        </Button>
        {enviados === null && consulta?.elegivel && consulta.total > 0 ? (
          <Button type="button" onClick={confirmar} disabled={enviando}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Reenviar para {consulta.total}
          </Button>
        ) : null}
      </footer>
    </Modal>
  );
}

// Arquivar tira a demanda da home do cliente e da matriz. Dois passos: o motivo (interno), depois a
// confirmação, para ninguém arquivar sem querer.
export function ArquivarModal({
  unidade,
  grupo,
  onClose,
  onFeito,
}: {
  unidade: ClienteUnidade;
  grupo: string;
  onClose: () => void;
  onFeito: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const confirmar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!confirmando) {
      setConfirmando(true);
      return;
    }
    setEnviando(true);
    setErro(null);
    const resposta = await chamar(`/api/operacional/demandas/${unidade.id}/arquivar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ motivo }),
    });
    setEnviando(false);
    if (resposta.ok) onFeito();
    else setErro(resposta.erro);
  };

  return (
    <Modal titulo="Arquivar demanda" subtitulo={`${grupo} · ${unidade.nome}`} onClose={onClose}>
      <form onSubmit={confirmar} className="contents">
        <div className="space-y-3 px-6 py-5 text-sm">
          {confirmando ? (
            <>
              <p className="font-display text-base font-semibold">Tem certeza que deseja arquivar esta demanda?</p>
              <p className="text-muted-foreground">
                {unidade.nome} sai da home do cliente e da matriz. Se o questionário ainda não saiu, ele fica parado. Dá para desarquivar depois.
              </p>
              <p className="rounded-md bg-muted px-3 py-2">
                <span className="font-medium">Motivo:</span> {motivo.trim()}
              </p>
            </>
          ) : (
            <>
              <p className="text-muted-foreground">
                A demanda sai da home do cliente e da matriz. Se o questionário ainda não saiu, ele fica parado. Dá para desarquivar depois.
              </p>
              <label className="block space-y-1.5">
                <span className="font-medium">Motivo</span>
                <textarea
                  value={motivo}
                  onChange={(event) => setMotivo(event.target.value)}
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  placeholder="Ex.: cliente cancelou o contrato"
                  className={CAMPO}
                />
                <span className="block text-xs text-muted-foreground">Só a equipe BR MED vê.</span>
              </label>
            </>
          )}
          {erro ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{erro}</p> : null}
        </div>
        <footer className="flex justify-end gap-2 border-t border-border bg-muted/40 px-6 py-4">
          <Button type="button" variant="ghost" onClick={confirmando ? () => setConfirmando(false) : onClose} disabled={enviando}>
            {confirmando ? "Voltar" : "Cancelar"}
          </Button>
          <Button type="submit" variant="destructive" disabled={enviando || motivo.trim().length < 3}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
            {confirmando ? "Sim, arquivar" : "Continuar"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

type Arquivada = {
  id: string;
  brnet_group_id: string;
  group_name: string;
  unit_name: string;
  archived_at: string;
  archived_by: string | null;
  reason: string | null;
};

// Gaveta com as demandas arquivadas, para consultar o motivo e desarquivar.
export function ArquivadasGaveta({ aberta, onClose, onAlterada }: { aberta: boolean; onClose: () => void; onAlterada: () => void }) {
  const [lista, setLista] = useState<Arquivada[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [voltando, setVoltando] = useState<string | null>(null);
  useEsc(aberta, onClose);

  const carregar = useCallback(async () => {
    const resposta = await chamar("/api/operacional/demandas/arquivadas");
    if (resposta.ok) setLista(resposta.dados as Arquivada[]);
    else setErro(resposta.erro);
  }, []);

  useEffect(() => {
    if (!aberta) return;
    setLista(null);
    setErro(null);
    void carregar();
  }, [aberta, carregar]);

  const desarquivar = async (id: string) => {
    setVoltando(id);
    setErro(null);
    const resposta = await chamar(`/api/operacional/demandas/${id}/desarquivar`, { method: "POST" });
    setVoltando(null);
    if (!resposta.ok) return setErro(resposta.erro);
    setLista((atual) => (atual ?? []).filter((item) => item.id !== id));
    onAlterada();
  };

  if (!aberta) return null;
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in justify-end bg-foreground/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="arquivadas-titulo"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-card shadow-xl"
      >
        <header className="flex items-center gap-3 border-b border-border px-5 pb-4 pt-5">
          <h2 id="arquivadas-titulo" className="mr-auto font-display text-xl font-semibold">
            Demandas arquivadas
          </h2>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>
        <div className="flex-1 overflow-y-auto">
          {erro ? <p className="mx-5 mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{erro}</p> : null}
          {lista === null && !erro ? (
            <p className="flex items-center justify-center gap-2 px-6 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Carregando
            </p>
          ) : lista && lista.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">Nenhuma demanda arquivada.</p>
          ) : (
            <ul className="divide-y divide-border">
              {(lista ?? []).map((item) => (
                <li key={item.id} className="flex items-start gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" title={item.unit_name}>
                      {item.unit_name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{item.group_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {dataHora(item.archived_at)}
                      {item.archived_by ? ` · ${item.archived_by.replace(/^(client|staff):/, "")}` : ""}
                    </p>
                    {item.reason ? <p className="mt-1 text-xs">{item.reason}</p> : null}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => desarquivar(item.id)} disabled={voltando === item.id}>
                    {voltando === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArchiveRestore className="h-4 w-4" />}
                    Desarquivar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

// Demandas entregues: saem da matriz e do kanban e ficam aqui, com a data da entrega.
export function ConcluidasGaveta({
  aberta,
  onClose,
  itens,
}: {
  aberta: boolean;
  onClose: () => void;
  itens: Array<{ unidade: ClienteUnidade; grupo: { id: string; nome: string } }>;
}) {
  useEsc(aberta, onClose);
  if (!aberta) return null;
  const ordenados = [...itens].sort((a, b) =>
    String(b.unidade.jornada.entrega.data ?? "").localeCompare(String(a.unidade.jornada.entrega.data ?? "")),
  );
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in justify-end bg-foreground/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="concluidas-titulo"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-card shadow-xl"
      >
        <header className="flex items-center gap-3 border-b border-border px-5 pb-4 pt-5">
          <h2 id="concluidas-titulo" className="mr-auto font-display text-xl font-semibold">
            Concluídas
          </h2>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>
        <div className="flex-1 overflow-y-auto">
          {ordenados.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">Nenhuma AEP entregue ainda.</p>
          ) : (
            <ul className="divide-y divide-border">
              {ordenados.map(({ unidade, grupo }) => (
                <li key={unidade.id} className="flex items-start gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" title={unidade.nome}>
                      {unidade.nome}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{grupo.nome}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">Entregue {formatDiaMes(unidade.jornada.entrega.data) ?? ""}</span>
                  <Link
                    href={`/?${new URLSearchParams({ grupo: grupo.id, protocolo: unidade.id })}`}
                    className="shrink-0 text-xs font-medium text-primary hover:underline"
                  >
                    Ver
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
