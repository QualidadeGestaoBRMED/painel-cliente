"use client";

import { useCallback, useEffect, useState } from "react";

import { ArrowDown, ArrowUp, Check, Columns3, History, Loader2, Pencil, Plus, Settings, SlidersHorizontal, Tags, Users, X } from "lucide-react";

import { dataHora } from "@/src/components/operacional/formato";
import { OperacionalShell, type GrupoMenu } from "@/src/components/operacional/operacional-shell";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { cn } from "@/src/lib/utils";
import { PERMISSOES, type Permissao } from "@/src/types/acesso";

type Pessoa = { email: string; name: string; permissions: Permissao[]; active: boolean; updated_at: string; updated_by: string };
type Motivo = { id: string; kind: TipoMotivo; label: string; position: number; active: boolean };
type Parametro = {
  key: string;
  value: number | string;
  default: number | string;
  bounds: [number, number] | null;
  updated_at: string | null;
  updated_by: string | null;
};
type Alteracao = { area: string; ref: string; before: unknown; after: unknown; actor: string; at: string };
type TipoMotivo = "visit_cancel" | "demand_archive" | "request_reject";
type Aba = "pessoas" | "motivos" | "parametros" | "historico";

const ABAS: Array<{ id: Aba; rotulo: string; icone: typeof Users }> = [
  { id: "pessoas", rotulo: "Pessoas", icone: Users },
  { id: "motivos", rotulo: "Motivos", icone: Tags },
  { id: "parametros", rotulo: "Prazos e regras", icone: SlidersHorizontal },
  { id: "historico", rotulo: "Histórico", icone: History },
];

const FORMULARIOS: Array<{ tipo: TipoMotivo; rotulo: string; descricao: string }> = [
  { tipo: "visit_cancel", rotulo: "Cancelar visita", descricao: "Por que uma visita em aberto foi cancelada." },
  { tipo: "demand_archive", rotulo: "Arquivar demanda", descricao: "Por que a demanda saiu da home do cliente (interno)." },
  { tipo: "request_reject", rotulo: "Recusar solicitação", descricao: "Por que a BR MED não aceitou o pedido. O cliente lê." },
];

const PARAMETROS: Record<string, { rotulo: string; descricao: string; unidade?: string }> = {
  options_ttl_days: { rotulo: "Validade das datas sugeridas", descricao: "Quanto tempo o cliente tem para escolher uma data de visita ou apresentação.", unidade: "dias" },
  default_dispatch_hour: { rotulo: "Horário padrão do disparo", descricao: "Hora (São Paulo) em que o questionário sai quando o suporte aprova sem escolher.", unidade: "h" },
  default_form_id: { rotulo: "Formulário padrão do questionário", descricao: "Formulário do Tally usado quando o suporte aprova sem escolher um." },
  quorum_close_window_hours: { rotulo: "Janela para o quórum fechar a coleta", descricao: "O quórum só fecha a coleta se foi atingido há menos que isso (datas antigas não fecham nada).", unidade: "h" },
  processing_timeout_hours: { rotulo: "Limite para o processamento do COPSOQ", descricao: "Sem o aviso de fim do COPSOQ depois disso, o processamento vira falha no painel.", unidade: "h" },
};

const CAMPO =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

async function chamar<T>(url: string, init?: RequestInit): Promise<{ ok: true; dados: T } | { ok: false; erro: string }> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
    const dados = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, dados: dados as T };
    return { ok: false, erro: dados?.error ?? dados?.detail ?? `Falha (${response.status}).` };
  } catch {
    return { ok: false, erro: "A Jornada não respondeu." };
  }
}

function Erro({ texto }: { texto: string | null }) {
  return texto ? <p className="mt-2 text-sm text-destructive">{texto}</p> : null;
}

function Carregando() {
  return (
    <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Carregando
    </p>
  );
}

// --- Pessoas ---

function FormPessoa({ pessoa, onFeito, onCancelar }: { pessoa: Pessoa | null; onFeito: () => void; onCancelar: () => void }) {
  const [email, setEmail] = useState(pessoa?.email ?? "");
  const [nome, setNome] = useState(pessoa?.name ?? "");
  const [marcadas, setMarcadas] = useState<Permissao[]>(pessoa?.permissions.filter((p) => p !== "view") ?? []);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const alternar = (chave: Permissao) =>
    setMarcadas((atual) => (atual.includes(chave) ? atual.filter((item) => item !== chave) : [...atual, chave]));
  const salvar = async () => {
    setEnviando(true);
    setErro(null);
    const permissoes: Permissao[] = marcadas.length ? marcadas : ["view"];
    const resultado = await chamar(`/api/configuracoes/pessoas/${encodeURIComponent(email.trim())}`, {
      method: "PUT",
      body: JSON.stringify({ nome, permissoes, ativo: true }),
    });
    setEnviando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    onFeito();
  };
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="font-display text-base font-semibold">{pessoa ? `Editar ${pessoa.name}` : "Adicionar pessoa ao operacional"}</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          E-mail
          <input className={cn(CAMPO, "mt-1")} value={email} onChange={(e) => setEmail(e.target.value)} disabled={Boolean(pessoa)} placeholder="nome@grupobrmed.com.br" />
        </label>
        <label className="text-sm font-medium">
          Nome
          <input className={cn(CAMPO, "mt-1")} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome e sobrenome" />
        </label>
      </div>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">O que pode fazer</legend>
        <p className="text-xs text-muted-foreground">Qualquer permissão já inclui ver o operacional. Sem nenhuma marcada, só vê.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {PERMISSOES.filter((item) => item.chave !== "view").map((item) => (
            <label
              key={item.chave}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors",
                marcadas.includes(item.chave) ? "border-[#007891] bg-[#007891]/5" : "border-border hover:bg-muted",
              )}
            >
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#007891]" checked={marcadas.includes(item.chave)} onChange={() => alternar(item.chave)} />
              <span>
                <span className="font-medium">{item.rotulo}</span>
                <span className="block text-xs text-muted-foreground">{item.descricao}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Erro texto={erro} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={salvar} disabled={enviando || !email.trim() || nome.trim().length < 2}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Salvar
        </Button>
        <Button variant="ghost" onClick={onCancelar} disabled={enviando}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function AbaPessoas() {
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<Pessoa | "nova" | null>(null);
  const carregar = useCallback(async () => {
    const resultado = await chamar<Pessoa[]>("/api/configuracoes/pessoas");
    if (resultado.ok) setPessoas(resultado.dados);
    else setErro(resultado.erro);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);
  const ativar = async (pessoa: Pessoa, ativo: boolean) => {
    const resultado = await chamar(`/api/configuracoes/pessoas/${encodeURIComponent(pessoa.email)}`, {
      method: "PUT",
      body: JSON.stringify({ nome: pessoa.name, permissoes: pessoa.permissions, ativo }),
    });
    if (!resultado.ok) setErro(resultado.erro);
    void carregar();
  };
  const rotulo = (chave: Permissao) => PERMISSOES.find((item) => item.chave === chave)?.rotulo ?? chave;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Quem opera o painel e o que cada um pode fazer. Os superadmins vêm da configuração da Jornada (`ALLOWED_EMAILS_NR_01`) e não aparecem aqui.
        </p>
        {editando ? null : (
          <Button onClick={() => setEditando("nova")}>
            <Plus className="h-4 w-4" /> Adicionar pessoa
          </Button>
        )}
      </div>
      {editando ? (
        <FormPessoa
          pessoa={editando === "nova" ? null : editando}
          onCancelar={() => setEditando(null)}
          onFeito={() => {
            setEditando(null);
            void carregar();
          }}
        />
      ) : null}
      <Erro texto={erro} />
      {pessoas === null ? (
        <Carregando />
      ) : pessoas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Ninguém cadastrado no operacional ainda.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {pessoas.map((pessoa) => (
            <li key={pessoa.email} className={cn("flex flex-wrap items-start gap-3 p-4", !pessoa.active && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {pessoa.name} {pessoa.active ? null : <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">sem acesso</span>}
                </p>
                <p className="text-sm text-muted-foreground">{pessoa.email}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pessoa.permissions
                    .filter((chave) => chave !== "view" || pessoa.permissions.length === 1)
                    .map((chave) => (
                      <span key={chave} className="rounded-full bg-[#007891]/10 px-2 py-0.5 text-xs font-medium text-[#00627A]">
                        {rotulo(chave)}
                      </span>
                    ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditando(pessoa)}>
                  <Pencil className="h-4 w-4" /> Editar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => ativar(pessoa, !pessoa.active)}>
                  {pessoa.active ? "Tirar acesso" : "Devolver acesso"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// --- Motivos ---

function ListaMotivos({ tipo }: { tipo: TipoMotivo }) {
  const [motivos, setMotivos] = useState<Motivo[] | null>(null);
  const [novo, setNovo] = useState("");
  const [renomeando, setRenomeando] = useState<{ id: string; texto: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(async () => {
    const resultado = await chamar<Motivo[]>(`/api/configuracoes/motivos?tipo=${tipo}`);
    if (resultado.ok) setMotivos(resultado.dados);
    else setErro(resultado.erro);
  }, [tipo]);
  useEffect(() => {
    void carregar();
  }, [carregar]);
  const mudar = async (id: string, corpo: Record<string, unknown>) => {
    setErro(null);
    const resultado = await chamar(`/api/configuracoes/motivos/${id}`, { method: "PATCH", body: JSON.stringify(corpo) });
    if (!resultado.ok) setErro(resultado.erro);
    await carregar();
  };
  const adicionar = async () => {
    setErro(null);
    const resultado = await chamar("/api/configuracoes/motivos", { method: "POST", body: JSON.stringify({ tipo, rotulo: novo }) });
    if (!resultado.ok) return setErro(resultado.erro);
    setNovo("");
    await carregar();
  };
  // Troca de lugar com o vizinho: as posições dos dois se invertem.
  const mover = async (indice: number, passo: -1 | 1) => {
    if (!motivos) return;
    const atual = motivos[indice];
    const vizinho = motivos[indice + passo];
    if (!vizinho) return;
    await mudar(atual.id, { posicao: vizinho.position });
    await mudar(vizinho.id, { posicao: atual.position });
  };

  if (motivos === null) return <Carregando />;
  return (
    <div>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {motivos.map((motivo, indice) => (
          <li key={motivo.id} className={cn("flex items-center gap-2 px-4 py-2.5", !motivo.active && "opacity-60")}>
            <div className="flex flex-col">
              <button type="button" aria-label="Subir" className="text-muted-foreground hover:text-foreground disabled:opacity-30" disabled={indice === 0} onClick={() => mover(indice, -1)}>
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button type="button" aria-label="Descer" className="text-muted-foreground hover:text-foreground disabled:opacity-30" disabled={indice === motivos.length - 1} onClick={() => mover(indice, 1)}>
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
            {renomeando?.id === motivo.id ? (
              <>
                <input className={cn(CAMPO, "h-9 flex-1")} value={renomeando.texto} onChange={(e) => setRenomeando({ id: motivo.id, texto: e.target.value })} autoFocus />
                <Button
                  size="sm"
                  onClick={async () => {
                    await mudar(motivo.id, { rotulo: renomeando.texto });
                    setRenomeando(null);
                  }}
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setRenomeando(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <span className="flex-1 text-sm">
                  {motivo.label} {motivo.active ? null : <span className="ml-1 text-xs text-muted-foreground">(desativado)</span>}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setRenomeando({ id: motivo.id, texto: motivo.label })}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => mudar(motivo.id, { ativo: !motivo.active })}>
                  {motivo.active ? "Desativar" : "Ativar"}
                </Button>
              </>
            )}
          </li>
        ))}
        <li className="flex items-center gap-2 px-4 py-2.5">
          <input className={cn(CAMPO, "h-9 flex-1")} value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Novo motivo" maxLength={120} />
          <Button size="sm" onClick={adicionar} disabled={novo.trim().length < 3}>
            <Plus className="h-4 w-4" /> Adicionar
          </Button>
        </li>
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        &quot;Outro&quot;, com texto livre, aparece sempre por último no formulário. Um motivo desativado sai das opções, mas continua no histórico das demandas.
      </p>
      <Erro texto={erro} />
    </div>
  );
}

function AbaMotivos() {
  const [tipo, setTipo] = useState<TipoMotivo>("visit_cancel");
  const atual = FORMULARIOS.find((item) => item.tipo === tipo)!;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FORMULARIOS.map((item) => (
          <button
            key={item.tipo}
            type="button"
            onClick={() => setTipo(item.tipo)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
              tipo === item.tipo ? "border-[#007891] bg-[#007891] text-white" : "border-border hover:bg-muted",
            )}
          >
            {item.rotulo}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{atual.descricao}</p>
      <ListaMotivos key={tipo} tipo={tipo} />
    </div>
  );
}

// --- Parâmetros ---

function LinhaParametro({ parametro, onSalvo }: { parametro: Parametro; onSalvo: () => void }) {
  const meta = PARAMETROS[parametro.key] ?? { rotulo: parametro.key, descricao: "" };
  const numerico = parametro.bounds !== null;
  const [valor, setValor] = useState(String(parametro.value));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const mudou = valor !== String(parametro.value);
  const salvar = async () => {
    setEnviando(true);
    setErro(null);
    const resultado = await chamar(`/api/configuracoes/parametros/${parametro.key}`, {
      method: "PUT",
      body: JSON.stringify({ valor: numerico ? Number(valor) : valor }),
    });
    setEnviando(false);
    if (!resultado.ok) return setErro(resultado.erro);
    onSalvo();
  };
  return (
    <li className="flex flex-wrap items-start gap-4 p-4">
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-medium">{meta.rotulo}</p>
        <p className="text-sm text-muted-foreground">{meta.descricao}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Padrão: {String(parametro.default) || "vazio"}
          {meta.unidade ? ` ${meta.unidade}` : ""}
          {parametro.bounds ? ` · entre ${parametro.bounds[0]} e ${parametro.bounds[1]}` : ""}
          {parametro.updated_by ? ` · alterado por ${parametro.updated_by.replace(/^staff:/, "")} em ${dataHora(parametro.updated_at ?? "")}` : ""}
        </p>
        <Erro texto={erro} />
      </div>
      <div className="flex items-center gap-2">
        <Input
          className="w-36"
          type={numerico ? "number" : "text"}
          min={parametro.bounds?.[0]}
          max={parametro.bounds?.[1]}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
        {meta.unidade ? <span className="text-sm text-muted-foreground">{meta.unidade}</span> : null}
        <Button size="sm" onClick={salvar} disabled={!mudou || enviando || valor.trim() === ""}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Salvar
        </Button>
      </div>
    </li>
  );
}

function AbaParametros() {
  const [parametros, setParametros] = useState<Parametro[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(async () => {
    const resultado = await chamar<Parametro[]>("/api/configuracoes/parametros");
    if (resultado.ok) setParametros(resultado.dados);
    else setErro(resultado.erro);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);
  if (parametros === null) return erro ? <Erro texto={erro} /> : <Carregando />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Valem a partir da próxima ação: o que já foi agendado ou disparado não muda.</p>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {parametros.map((parametro) => (
          <LinhaParametro key={`${parametro.key}:${parametro.value}`} parametro={parametro} onSalvo={carregar} />
        ))}
      </ul>
    </div>
  );
}

// --- Histórico ---

const AREAS: Record<string, string> = { staff: "Pessoa", reason: "Motivo", parameter: "Parâmetro" };

function resumo(alteracao: Alteracao): string {
  const depois = alteracao.after as Record<string, unknown> | number | string | null;
  const antes = alteracao.before as Record<string, unknown> | number | string | null;
  if (alteracao.area === "parameter") {
    return `${PARAMETROS[alteracao.ref]?.rotulo ?? alteracao.ref}: ${antes ?? "padrão"} → ${depois}`;
  }
  if (alteracao.area === "reason" && depois && typeof depois === "object") {
    const rotulo = String(depois.label ?? "");
    if (!antes) return `Novo motivo: ${rotulo}`;
    const anterior = antes as Record<string, unknown>;
    if (anterior.active !== depois.active) return `${depois.active ? "Ativado" : "Desativado"}: ${rotulo}`;
    if (anterior.label !== depois.label) return `Renomeado: ${anterior.label} → ${rotulo}`;
    return `Reordenado: ${rotulo}`;
  }
  if (alteracao.area === "staff" && depois && typeof depois === "object") {
    const nome = `${depois.name} (${alteracao.ref})`;
    if (!antes) return `Adicionada: ${nome}`;
    if ((antes as Record<string, unknown>).active !== depois.active) return `${depois.active ? "Acesso devolvido" : "Acesso retirado"}: ${nome}`;
    return `Permissões ou nome alterados: ${nome}`;
  }
  return alteracao.ref;
}

function AbaHistorico() {
  const [itens, setItens] = useState<Alteracao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    void chamar<Alteracao[]>("/api/configuracoes/historico").then((resultado) => (resultado.ok ? setItens(resultado.dados) : setErro(resultado.erro)));
  }, []);
  if (itens === null) return erro ? <Erro texto={erro} /> : <Carregando />;
  if (itens.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma alteração ainda.</p>;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {itens.map((item, indice) => (
        <li key={indice} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{AREAS[item.area] ?? item.area}</span>
          <span className="min-w-0 flex-1">{resumo(item)}</span>
          <span className="text-xs text-muted-foreground">
            {item.actor.replace(/^staff:/, "")} · {dataHora(item.at)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function ConfiguracoesClient({ usuario }: { usuario?: string }) {
  const [aba, setAba] = useState<Aba>("pessoas");
  const menu: GrupoMenu[] = [
    { titulo: "Menu principal", itens: [{ rotulo: "Kanban", icone: Columns3, href: "/operacional" }] },
    { titulo: "Sistema", itens: [{ rotulo: "Configurações", icone: Settings, ativo: true }] },
  ];
  return (
    <OperacionalShell grupos={menu} usuario={usuario}>
      <div className="px-4 pb-10 pt-6 sm:px-[34px] sm:pt-[30px]">
        <div className="mx-auto w-full max-w-5xl">
          <div className="text-[11px] font-semibold tracking-[0.15em] text-[#767A7B]">OPERACIONAL NR-01</div>
          <h1 className="font-display text-2xl font-semibold">Configurações</h1>
          <p className="mt-1 text-sm text-muted-foreground">Só os superadmins veem esta tela. Toda alteração fica no histórico.</p>
          <div role="tablist" className="mt-6 flex gap-1 border-b border-border">
            {ABAS.map((item) => {
              const Icone = item.icone;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={aba === item.id}
                  onClick={() => setAba(item.id)}
                  className={cn(
                    "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold transition-colors",
                    aba === item.id ? "border-[#007891] text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icone className="h-4 w-4" />
                  {item.rotulo}
                </button>
              );
            })}
          </div>
          <div role="tabpanel" className="pt-6">
            {aba === "pessoas" ? <AbaPessoas /> : aba === "motivos" ? <AbaMotivos /> : aba === "parametros" ? <AbaParametros /> : <AbaHistorico />}
          </div>
        </div>
      </div>
    </OperacionalShell>
  );
}
