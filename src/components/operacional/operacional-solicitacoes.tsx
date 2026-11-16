"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Check, ChevronRight, FileSpreadsheet, Loader2, X } from "lucide-react";

import { campoDataHora, data, dataHora } from "@/src/components/operacional/formato";
import { CopiarLink } from "@/src/components/operacional/copiar-link";
import { usePode } from "@/src/components/operacional/acesso-context";
import { MotivosCheckbox, type MotivoEscolhido } from "@/src/components/operacional/motivos";
import { Button } from "@/src/components/ui/button";
import { linkDaSolicitacao } from "@/src/lib/links-operacional";
import { cn } from "@/src/lib/utils";
import type { OperacionalSolicitacao, OperacionalSolicitacaoStatus } from "@/src/types/operacional";

export const STATUS_SOLICITACAO: Array<{
  id: OperacionalSolicitacaoStatus;
  label: string;
}> = [
  { id: "sent", label: "Aguardando" },
  { id: "accepted", label: "Aprovadas" },
  { id: "rejected", label: "Recusadas" },
];

const numero = new Intl.NumberFormat("pt-BR");

const CAMPO =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

// Quem entra na campanha: tudo o que o `validar-planilha` não bloqueou.
function participantes(solicitacao: OperacionalSolicitacao) {
  if (!solicitacao.summary || typeof solicitacao.summary !== "object") return null;
  return Object.entries(solicitacao.summary)
    .filter(([status]) => status !== "bloqueado")
    .reduce((total, [, quantidade]) => total + Number(quantidade || 0), 0);
}

type Falha = { mensagem: string; jaDecidida: boolean };

async function enviar(url: string, corpo: unknown): Promise<Falha | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    if (response.ok) return null;
    // A Jornada só acha solicitações aguardando: 404 é decisão já tomada (outra aba, outra pessoa).
    if (response.status === 404) {
      return {
        mensagem: "Esta solicitação já foi decidida. A lista foi atualizada.",
        jaDecidida: true,
      };
    }
    const dados = await response.json().catch(() => ({}));
    return {
      mensagem: dados?.error ?? dados?.detail ?? `Falha (${response.status}).`,
      jaDecidida: false,
    };
  } catch {
    return { mensagem: "A Jornada não respondeu.", jaDecidida: false };
  }
}

// Data de hoje em São Paulo (`YYYY-MM-DD`), para o início quando o cliente não sugeriu data.
function hojeEmSaoPaulo() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

type Decisao = {
  tipo: "aprovar" | "recusar";
  solicitacao: OperacionalSolicitacao;
};

function LinhaSolicitacao({
  solicitacao,
  aguardando,
  destacada,
  onDecidir,
  onDestacar,
  onVerDemanda,
}: {
  solicitacao: OperacionalSolicitacao;
  aguardando: boolean;
  destacada: boolean;
  onDecidir: (decisao: Decisao) => void;
  onDestacar: () => void;
  onVerDemanda: (id: string) => void;
}) {
  const podeDecidir = usePode()("requests");
  const linha = useRef<HTMLLIElement>(null);
  // Aberta por link: a solicitação rola até a vista.
  useEffect(() => {
    if (destacada) linha.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    // Só ao chegar em destaque, não a cada clique na linha.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const total = participantes(solicitacao);
  const bloqueados = Number(solicitacao.summary?.bloqueado ?? 0);
  const quem = solicitacao.requested_by.replace(/^(client|staff):/, "");
  const itens: Array<[string, string, string?]> = [
    ["Enviada", data(solicitacao.created_at), `por ${quem}`],
    ["Colaboradores", total !== null ? numero.format(total) : "—", bloqueados > 0 ? `${numero.format(bloqueados)} bloqueados` : undefined],
    ["Início sugerido", data(solicitacao.start_suggested_for)],
    ["Disparo sugerido", dataHora(solicitacao.dispatch_suggested_at)],
  ];
  return (
    <li
      ref={linha}
      id={`solicitacao-${solicitacao.id}`}
      onClick={onDestacar}
      className={cn("py-3.5 pl-11 pr-5 transition-colors", destacada && "bg-[#007891]/[0.06] shadow-[inset_3px_0_0_#007891]")}
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold" title={solicitacao.unit_name}>
          {solicitacao.unit_name}
        </p>
        <CopiarLink caminho={linkDaSolicitacao(solicitacao.id)} rotulo="Copiar link da solicitação" compacto />
        {solicitacao.demand_id ? (
          <Button size="sm" variant="outline" onClick={() => onVerDemanda(solicitacao.demand_id!)}>
            Ver demanda
          </Button>
        ) : null}
        {aguardando && podeDecidir ? (
          <div className="flex shrink-0 gap-1">
            <Button size="sm" variant="ghost" onClick={() => onDecidir({ tipo: "recusar", solicitacao })} aria-label="Recusar" title="Recusar">
              <X className="h-4 w-4" />
            </Button>
            <Button size="sm" onClick={() => onDecidir({ tipo: "aprovar", solicitacao })}>
              <Check className="h-4 w-4" />
              Aprovar
            </Button>
          </div>
        ) : null}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {itens.map(([rotulo, valor, extra]) => (
          <div key={rotulo} className="min-w-0">
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd className="truncate font-medium" title={extra ? `${valor} · ${extra}` : valor}>
              {valor}
              {extra ? <span className="font-normal text-muted-foreground"> · {extra}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground" title={solicitacao.roster_name}>
        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{solicitacao.roster_name}</span>
      </p>
      {solicitacao.rejection_reason ? (
        <p className="mt-2 rounded-md bg-destructive/5 px-2.5 py-1.5 text-xs">
          <span className="font-medium text-destructive">Motivo: </span>
          {solicitacao.rejection_reason}
        </p>
      ) : null}
    </li>
  );
}

// Fila do suporte numa gaveta lateral (abre pelo botão do topo), agrupada por grupo: o grupo é a
// linha de cima e abre as solicitações dele.
export function OperacionalSolicitacoes({
  aberta,
  onClose,
  solicitacoes,
  status,
  onStatus,
  carregando,
  erro,
  onDecidida,
  destaque = null,
  onDestacar = () => undefined,
  onVerDemanda = () => undefined,
}: {
  aberta: boolean;
  onClose: () => void;
  solicitacoes: OperacionalSolicitacao[];
  status: OperacionalSolicitacaoStatus;
  onStatus: (status: OperacionalSolicitacaoStatus) => void;
  carregando: boolean;
  erro: string | null;
  onDecidida: () => void;
  // Solicitação em foco (aberta por link ou clicada): fica marcada e vai para a barra de endereço.
  destaque?: string | null;
  onDestacar?: (id: string) => void;
  onVerDemanda?: (demandaId: string) => void;
}) {
  const [decisao, setDecisao] = useState<Decisao | null>(null);
  const [fechados, setFechados] = useState<Set<string>>(new Set());
  const grupos = useMemo(() => {
    const porGrupo = new Map<string, { id: string; nome: string; itens: OperacionalSolicitacao[] }>();
    for (const item of solicitacoes) {
      const grupo = porGrupo.get(item.brnet_group_id) ?? {
        id: item.brnet_group_id,
        nome: item.group_name,
        itens: [],
      };
      grupo.itens.push(item);
      porGrupo.set(item.brnet_group_id, grupo);
    }
    return [...porGrupo.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [solicitacoes]);
  const alternar = (id: string) =>
    setFechados((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });

  // Com o modal de decisão aberto, o Esc fecha só ele.
  useEffect(() => {
    if (!aberta || decisao) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aberta, decisao, onClose]);

  if (!aberta) return null;

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in justify-end bg-foreground/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="solicitacoes-titulo"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-card shadow-xl"
      >
        <header className="space-y-3 border-b border-border px-5 pb-4 pt-5">
          <div className="flex items-center gap-3">
            <h2 id="solicitacoes-titulo" className="mr-auto font-display text-xl font-semibold">
              Solicitações
            </h2>
            <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar solicitações">
            {STATUS_SOLICITACAO.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={status === item.id}
                onClick={() => onStatus(item.id)}
                className={cn(
                  "inline-flex h-8 items-center rounded-full border px-3 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  status === item.id ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted",
                )}
              >
                {item.label}
                {status === item.id && !carregando ? ` (${solicitacoes.length})` : ""}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          {erro ? (
            <p className="px-6 py-8 text-center text-sm text-destructive">{erro}</p>
          ) : carregando ? (
            <div className="space-y-2 px-6 py-6">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="h-10 animate-pulse rounded bg-muted" />
              ))}
            </div>
          ) : grupos.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">
              {status === "sent" ? "Nenhuma solicitação aguardando decisão." : "Nada por aqui."}
            </p>
          ) : (
            grupos.map((grupo) => {
              const aberto = !fechados.has(grupo.id);
              return (
                <div key={grupo.id}>
                  <button
                    type="button"
                    onClick={() => alternar(grupo.id)}
                    aria-expanded={aberto}
                    className="flex w-full items-center gap-2 border-b border-border bg-muted/50 px-5 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-90")} />
                    <span className="truncate text-sm font-semibold" title={`BR NET ${grupo.id}`}>
                      {grupo.nome}
                    </span>
                    <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">{grupo.itens.length}</span>
                  </button>
                  {aberto ? (
                    <ul className="divide-y divide-border border-b border-border">
                      {grupo.itens.map((solicitacao) => (
                        <LinhaSolicitacao
                          key={solicitacao.id}
                          solicitacao={solicitacao}
                          aguardando={status === "sent"}
                          destacada={destaque === solicitacao.id}
                          onDecidir={setDecisao}
                          onDestacar={() => onDestacar(solicitacao.id)}
                          onVerDemanda={onVerDemanda}
                        />
                      ))}
                    </ul>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <DecisaoModal
          decisao={decisao}
          onClose={() => setDecisao(null)}
          onFeito={() => {
            setDecisao(null);
            onDecidida();
          }}
          onDesatualizada={onDecidida}
        />
      </aside>
    </div>
  );
}

function DecisaoModal({
  decisao,
  onClose,
  onFeito,
  onDesatualizada,
}: {
  decisao: Decisao | null;
  onClose: () => void;
  onFeito: () => void;
  onDesatualizada: () => void;
}) {
  const [inicio, setInicio] = useState("");
  const [disparo, setDisparo] = useState("");
  // Enquanto o suporte não mexe no disparo, ele acompanha o início (9h do mesmo dia).
  const [disparoEditado, setDisparoEditado] = useState(false);
  const [motivo, setMotivo] = useState<MotivoEscolhido>({ texto: "", valido: false });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Cada solicitação começa limpa, com as datas sugeridas pelo cliente já preenchidas.
  useEffect(() => {
    if (!decisao) return;
    const sugerido = campoDataHora(decisao.solicitacao.dispatch_suggested_at);
    const dia = decisao.solicitacao.start_suggested_for?.slice(0, 10) || sugerido.slice(0, 10) || hojeEmSaoPaulo();
    setInicio(dia);
    setDisparo(sugerido || `${dia}T09:00`);
    setDisparoEditado(Boolean(sugerido));
    setMotivo({ texto: "", valido: false });
    setErro(null);
  }, [decisao]);

  useEffect(() => {
    if (!decisao) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [decisao, onClose]);

  if (!decisao) return null;
  const aprovar = decisao.tipo === "aprovar";
  const base = `/api/operacional/solicitacoes/${decisao.solicitacao.id}`;

  const confirmar = async (event: React.FormEvent) => {
    event.preventDefault();
    setEnviando(true);
    setErro(null);
    const falha = aprovar ? await enviar(`${base}/aprovar`, { inicio, disparo }) : await enviar(`${base}/recusar`, { motivo: motivo.texto });
    setEnviando(false);
    if (!falha) return onFeito();
    setErro(falha.mensagem);
    if (falha.jaDecidida) onDesatualizada();
  };

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-foreground/40 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="decisao-titulo"
        onSubmit={confirmar}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg animate-modal-pop overflow-hidden rounded-2xl bg-card shadow-xl motion-reduce:animate-none"
      >
        <header className="flex items-start gap-3 border-b border-border px-6 pb-4 pt-5">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">
              {decisao.solicitacao.group_name} · {decisao.solicitacao.unit_name}
            </p>
            <h2 id="decisao-titulo" className="font-display text-xl font-semibold">
              {aprovar ? "Aprovar solicitação" : "Recusar solicitação"}
            </h2>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </header>

        <div className="space-y-4 px-6 py-5 text-sm">
          {aprovar ? (
            <>
              <label className="block space-y-1.5">
                <span className="font-medium">Início da demanda</span>
                <input
                  type="date"
                  value={inicio}
                  onChange={(event) => {
                    setInicio(event.target.value);
                    if (!disparoEditado && event.target.value) setDisparo(`${event.target.value}T09:00`);
                  }}
                  required
                  className={CAMPO}
                />
                <span className="block text-xs text-muted-foreground">Pode ser meses à frente. Até lá, a unidade aparece como não iniciada.</span>
              </label>
              <label className="block space-y-1.5">
                <span className="font-medium">Disparo do questionário</span>
                <input
                  type="datetime-local"
                  value={disparo}
                  onChange={(event) => {
                    setDisparo(event.target.value);
                    setDisparoEditado(true);
                  }}
                  required
                  className={CAMPO}
                />
                <span className="block text-xs text-muted-foreground">
                  Horário de Brasília. A visita técnica, se houver, é definida depois pela segurança.
                </span>
              </label>
            </>
          ) : (
            <div className="space-y-1.5">
              <MotivosCheckbox key={decisao.solicitacao.id} tipo="request_reject" legenda="Motivo" onChange={setMotivo} />
              <span className="block text-xs text-muted-foreground">O cliente lê o motivo na home dele.</span>
            </div>
          )}
          {erro ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">{erro}</p> : null}
        </div>

        <footer className="flex justify-end gap-2 border-t border-border bg-muted/40 px-6 py-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant={aprovar ? "default" : "destructive"} disabled={enviando || (!aprovar && !motivo.valido)}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {aprovar ? "Aprovar" : "Recusar"}
          </Button>
        </footer>
      </form>
    </div>
  );
}
