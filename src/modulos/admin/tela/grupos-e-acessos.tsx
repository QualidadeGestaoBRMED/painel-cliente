"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Loader2, Trash2 } from "lucide-react";

import { TituloDaPagina } from "@/src/modulos/admin/tela/area";
import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { Label } from "@/src/compartilhado/ui/label";
import { normalizeText } from "@/src/compartilhado/normalize";
import { cn } from "@/src/compartilhado/utils";

type Grupo = { grupoId: string; grupoNome: string; atualizadoPor: string; atualizadoEm: string };
type Acesso = { email: string; grupoId: string; empresas: string[]; criadoPor: string; criadoEm: string };
type GrupoDoBrNet = { grupoId: string; grupoNome: string; demandas: number };
type Dados = { grupos: Grupo[]; acessos: Acesso[]; disponiveis: GrupoDoBrNet[] };
type Empresa = { empresaId: string; nome: string; demandas: number };

const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

async function chamar<T = null>(url: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (resposta.status === 204) return null as T;
  const corpo = (await resposta.json().catch(() => ({}))) as T & { error?: string };
  if (!resposta.ok) throw new Error(corpo.error ?? `Falha (${resposta.status}).`);
  return corpo;
}

function Secao({ titulo, descricao, children }: { titulo: string; descricao: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#DFE0E2] bg-white p-5 dark:border-border dark:bg-card sm:p-6">
      <h2 className="text-[17px] font-medium text-[#193B4F] dark:text-foreground">{titulo}</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">{descricao}</p>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

const SELECT =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// Libera um grupo do BR NET no painel. A lista vem das demandas NR-01 do Pipefy: o grupo é o do
// registro "DB - BR NET" ligado ao card pai.
function NovoGrupo({ disponiveis, cadastrados, onSalvo }: { disponiveis: GrupoDoBrNet[]; cadastrados: Grupo[]; onSalvo: () => void }) {
  const [grupoId, setGrupoId] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const jaCadastrados = new Set(cadastrados.map((grupo) => grupo.grupoId));
  const opcoes = disponiveis.filter((grupo) => !jaCadastrados.has(grupo.grupoId));

  const salvar = async () => {
    setErro(null);
    try {
      await chamar("/api/admin/grupos", { method: "POST", body: JSON.stringify({ grupoId }) });
      setGrupoId("");
      onSalvo();
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="grupo-id">Grupo do BR NET</Label>
        <select id="grupo-id" className={SELECT} value={grupoId} onChange={(e) => setGrupoId(e.target.value)}>
          <option value="">Escolha… ({opcoes.length} grupos com NR-01 no Pipefy)</option>
          {opcoes.map((grupo) => (
            <option key={grupo.grupoId} value={grupo.grupoId}>
              {grupo.grupoNome} · {grupo.grupoId} · {grupo.demandas} demanda(s)
            </option>
          ))}
        </select>
      </div>
      <Button type="button" onClick={salvar} disabled={!grupoId}>
        Liberar grupo
      </Button>
      {erro ? <p className="text-xs text-critico md:col-span-2">{erro}</p> : null}
    </div>
  );
}

// E-mail → grupo, com as empresas (empresa_id do BR NET) que ele vê (nenhuma marcada = o grupo inteiro).
function NovoAcesso({ grupos, onSalvo }: { grupos: Grupo[]; onSalvo: () => void }) {
  const [email, setEmail] = useState("");
  const [grupoId, setGrupoId] = useState("");
  const [unidades, setUnidades] = useState<Empresa[] | null>(null);
  // "Todas" vale para o grupo inteiro, inclusive unidades que entrarem depois; marcar uma a uma fixa a lista.
  const [todas, setTodas] = useState(true);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setUnidades(null);
    setTodas(true);
    setMarcadas(new Set());
    if (!grupoId) return;
    let cancelado = false;
    chamar<{ empresas: Empresa[] }>(`/api/admin/grupos/unidades?grupoId=${encodeURIComponent(grupoId)}`)
      .then((r) => !cancelado && setUnidades(r.empresas))
      .catch((error: Error) => !cancelado && setErro(error.message));
    return () => {
      cancelado = true;
    };
  }, [grupoId]);

  const visiveis = useMemo(
    () => (unidades ?? []).filter((unidade) => normalizeText(`${unidade.nome} ${unidade.empresaId}`).includes(normalizeText(filtro))),
    [unidades, filtro],
  );

  const salvar = async () => {
    setErro(null);
    try {
      await chamar("/api/admin/acessos", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), grupoId, empresas: todas ? [] : [...marcadas] }),
      });
      setEmail("");
      setTodas(true);
      setMarcadas(new Set());
      onSalvo();
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  // Desmarcar uma unidade com "Todas" ligado deixa marcadas todas as outras.
  const alternar = (nome: string) => {
    const proximo = new Set(todas ? (unidades ?? []).map((unidade) => unidade.empresaId) : marcadas);
    if (proximo.has(nome)) proximo.delete(nome);
    else proximo.add(nome);
    setTodas(false);
    setMarcadas(proximo);
  };

  const alternarTodas = () => {
    setTodas((atual) => !atual);
    setMarcadas(new Set());
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="acesso-email">E-mail</Label>
          <Input id="acesso-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pessoa@cliente.com.br" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="acesso-grupo">Grupo</Label>
          <select id="acesso-grupo" className={SELECT} value={grupoId} onChange={(e) => setGrupoId(e.target.value)}>
            <option value="">Escolha…</option>
            {grupos.map((grupo) => (
              <option key={grupo.grupoId} value={grupo.grupoId}>
                {grupo.grupoNome} · {grupo.grupoId}
              </option>
            ))}
          </select>
        </div>
        <Button type="button" onClick={salvar} disabled={!email || !grupoId || !unidades || (!todas && marcadas.size === 0)}>
          Salvar acesso
        </Button>
      </div>
      {grupoId ? (
        <div className="rounded-lg border border-border">
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={todas} onChange={alternarTodas} disabled={!unidades} />
              Todas ({unidades?.length ?? "…"})
            </label>
            <span className="text-xs text-muted-foreground">
              {todas
                ? "Vê o grupo inteiro, inclusive unidades novas"
                : marcadas.size === 0
                  ? "Marque ao menos uma unidade"
                  : `${marcadas.size} de ${unidades?.length ?? 0} marcada(s)`}
            </span>
            <Input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar unidades" className="ml-auto h-8 max-w-[16rem]" />
          </div>
          {!unidades ? (
            <p className="flex items-center gap-2 px-3 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando unidades…
            </p>
          ) : (
            <ul className="grid max-h-64 gap-x-4 overflow-y-auto px-3 py-2 sm:grid-cols-2">
              {visiveis.map((unidade) => (
                <li key={unidade.empresaId}>
                  <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={todas || marcadas.has(unidade.empresaId)}
                      onChange={() => alternar(unidade.empresaId)}
                    />
                    <span className="truncate" title={`${unidade.nome} · empresa_id ${unidade.empresaId}`}>
                      {unidade.nome}
                    </span>
                    {unidade.demandas > 1 ? <span className="shrink-0 text-xs text-muted-foreground">{unidade.demandas} demandas</span> : null}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {erro ? <p className="text-xs text-critico">{erro}</p> : null}
    </div>
  );
}

export function GruposEAcessos() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    chamar<Dados>("/api/admin")
      .then((r) => {
        setDados(r);
        setErro(null);
      })
      .catch((error: Error) => setErro(error.message));
  }, []);

  useEffect(carregar, [carregar]);

  const remover = async (url: string, confirmacao: string) => {
    if (!window.confirm(confirmacao)) return;
    try {
      await chamar(url, { method: "DELETE" });
      carregar();
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  const nomeDoGrupo = new Map((dados?.grupos ?? []).map((grupo) => [grupo.grupoId, grupo.grupoNome]));

  return (
    <div className="mx-auto flex w-full max-w-[72rem] flex-col gap-5 p-4 sm:p-6 lg:p-8">
          <TituloDaPagina
            titulo="Grupos e acessos"
            descricao="Libere os grupos do BR NET no painel e defina quais e-mails de clientes veem quais unidades."
          />
          {erro ? <p className="rounded-md border border-critico/40 bg-critico/10 px-4 py-2 text-sm text-critico">{erro}</p> : null}
          {!dados ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </p>
          ) : (
            <>
              <Secao
                titulo="Grupos"
                descricao='Grupos do BR NET com demanda NR-01 no Pipefy (pelo registro "DB - BR NET" do card pai). Só os liberados aparecem no painel e na auditoria.'
              >
                <NovoGrupo disponiveis={dados.disponiveis} cadastrados={dados.grupos} onSalvo={carregar} />
                <Tabela
                  vazio="Nenhum grupo cadastrado."
                  cabecalho={["grupo_id", "Grupo", "Liberado", ""]}
                  linhas={dados.grupos.map((grupo) => [
                    grupo.grupoId,
                    grupo.grupoNome,
                    `${dia.format(new Date(grupo.atualizadoEm))} · ${grupo.atualizadoPor}`,
                    <BotaoRemover
                      key="x"
                      rotulo={`Remover o grupo ${grupo.grupoNome}`}
                      onClick={() =>
                        remover(
                          `/api/admin/grupos?grupoId=${encodeURIComponent(grupo.grupoId)}`,
                          `Remover ${grupo.grupoNome}? Os acessos a este grupo também serão apagados.`,
                        )
                      }
                    />,
                  ])}
                />
              </Secao>

              <Secao
                titulo="Quem vê o quê"
                descricao="Cada e-mail só entra no painel se estiver aqui, e só vê as unidades marcadas (ou todas do grupo). O login é com a conta Google desse e-mail."
              >
                <NovoAcesso grupos={dados.grupos} onSalvo={carregar} />
                <Tabela
                  vazio="Nenhum acesso cadastrado."
                  cabecalho={["E-mail", "Grupo", "Unidades", "Cadastrado", ""]}
                  linhas={dados.acessos.map((acesso) => [
                    acesso.email,
                    nomeDoGrupo.get(acesso.grupoId) ?? acesso.grupoId,
                    acesso.empresas.length === 0 ? "Todas" : <span title={acesso.empresas.join(", ")}>{acesso.empresas.length} empresa(s)</span>,
                    `${dia.format(new Date(acesso.criadoEm))} · ${acesso.criadoPor}`,
                    <BotaoRemover
                      key="x"
                      rotulo={`Remover o acesso de ${acesso.email}`}
                      onClick={() =>
                        remover(
                          `/api/admin/acessos?email=${encodeURIComponent(acesso.email)}&grupoId=${encodeURIComponent(acesso.grupoId)}`,
                          `Remover o acesso de ${acesso.email} a ${nomeDoGrupo.get(acesso.grupoId) ?? acesso.grupoId}?`,
                        )
                      }
                    />,
                  ])}
                />
              </Secao>
            </>
          )}
    </div>
  );
}

function BotaoRemover({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" onClick={onClick} aria-label={rotulo} title={rotulo}>
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}

function Tabela({ cabecalho, linhas, vazio }: { cabecalho: string[]; linhas: React.ReactNode[][]; vazio: string }) {
  if (linhas.length === 0) return <p className="text-sm text-muted-foreground">{vazio}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            {cabecalho.map((titulo, index) => (
              <th key={index} className="px-3 py-2 font-medium">
                {titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {linhas.map((linha, index) => (
            <tr key={index}>
              {linha.map((celula, coluna) => (
                <td key={coluna} className={cn("px-3 py-2", coluna === linha.length - 1 && "w-10 text-right")}>
                  {celula}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
