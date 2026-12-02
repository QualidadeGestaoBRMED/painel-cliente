"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { ArrowLeft, Loader2, Search, Trash2 } from "lucide-react";

import { LogoutButton } from "@/src/components/auth/logout-button";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { normalizeText } from "@/src/core/utils/normalize";
import { cn } from "@/src/lib/utils";

type Grupo = { grupoId: string; grupoNome: string; atualizadoPor: string; atualizadoEm: string };
type Acesso = { email: string; grupoId: string; unidades: string[]; criadoPor: string; criadoEm: string };
type Dados = { grupos: Grupo[]; acessos: Acesso[]; gruposSnapshot: string[] };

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

// grupo_id do BR NET → grupo do snapshot. O COPSOQ sugere qual é; o admin confirma.
function NovoGrupo({ gruposSnapshot, onSalvo }: { gruposSnapshot: string[]; onSalvo: () => void }) {
  const [grupoId, setGrupoId] = useState("");
  const [grupoNome, setGrupoNome] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [dica, setDica] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const buscar = async () => {
    setBuscando(true);
    setErro(null);
    setDica(null);
    try {
      const r = await chamar<{ nomeCopsoq: string | null; grupoSnapshot: string | null; candidatos: string[] }>(
        `/api/admin/grupos/resolver?grupoId=${encodeURIComponent(grupoId.trim())}`,
      );
      if (r.grupoSnapshot) {
        setGrupoNome(r.grupoSnapshot);
        setDica(`Encontrado pelo COPSOQ${r.nomeCopsoq ? ` (${r.nomeCopsoq})` : ""}. Confira e salve.`);
      } else if (r.nomeCopsoq) {
        setDica(`O COPSOQ chama este grupo de "${r.nomeCopsoq}", mas não achamos o par no snapshot. Escolha na lista.`);
      } else {
        setDica("O COPSOQ não tem avaliações deste grupo. Escolha o grupo do snapshot na lista.");
      }
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setBuscando(false);
    }
  };

  const salvar = async () => {
    setErro(null);
    try {
      await chamar("/api/admin/grupos", { method: "POST", body: JSON.stringify({ grupoId: grupoId.trim(), grupoNome }) });
      setGrupoId("");
      setGrupoNome("");
      setDica(null);
      onSalvo();
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  return (
    <div className="grid gap-3 md:grid-cols-[12rem_minmax(0,1fr)_auto] md:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="grupo-id">grupo_id (BR NET)</Label>
        <div className="flex gap-2">
          <Input id="grupo-id" inputMode="numeric" value={grupoId} onChange={(e) => setGrupoId(e.target.value.replace(/\D/g, ""))} placeholder="ex.: 2523" />
          <Button type="button" variant="outline" size="icon" onClick={buscar} disabled={!grupoId || buscando} aria-label="Buscar no COPSOQ" title="Buscar no COPSOQ">
            {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </Button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="grupo-nome">Grupo no snapshot do Pipefy</Label>
        <select id="grupo-nome" className={SELECT} value={grupoNome} onChange={(e) => setGrupoNome(e.target.value)}>
          <option value="">Escolha…</option>
          {gruposSnapshot.map((nome) => (
            <option key={nome} value={nome}>
              {nome}
            </option>
          ))}
        </select>
      </div>
      <Button type="button" onClick={salvar} disabled={!grupoId || !grupoNome}>
        Salvar grupo
      </Button>
      {dica || erro ? (
        <p className={cn("text-xs md:col-span-3", erro ? "text-critico" : "text-muted-foreground")}>{erro ?? dica}</p>
      ) : null}
    </div>
  );
}

// E-mail → grupo, com as unidades que ele vê (nenhuma marcada = o grupo inteiro).
function NovoAcesso({ grupos, onSalvo }: { grupos: Grupo[]; onSalvo: () => void }) {
  const [email, setEmail] = useState("");
  const [grupoId, setGrupoId] = useState("");
  const [unidades, setUnidades] = useState<string[] | null>(null);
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
    chamar<{ unidades: string[] }>(`/api/admin/grupos/unidades?grupoId=${encodeURIComponent(grupoId)}`)
      .then((r) => !cancelado && setUnidades(r.unidades))
      .catch((error: Error) => !cancelado && setErro(error.message));
    return () => {
      cancelado = true;
    };
  }, [grupoId]);

  const visiveis = useMemo(
    () => (unidades ?? []).filter((unidade) => normalizeText(unidade).includes(normalizeText(filtro))),
    [unidades, filtro],
  );

  const salvar = async () => {
    setErro(null);
    try {
      await chamar("/api/admin/acessos", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), grupoId, unidades: todas ? [] : [...marcadas] }),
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
    const proximo = new Set(todas ? unidades ?? [] : marcadas);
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
                <li key={unidade}>
                  <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                    <input type="checkbox" checked={todas || marcadas.has(unidade)} onChange={() => alternar(unidade)} />
                    <span className="truncate" title={unidade}>
                      {unidade}
                    </span>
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

export default function AdminClient() {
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
    <main className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 flex h-14 items-center gap-4 bg-[#273b4b] px-4 text-white sm:px-5">
        <img src="/marca-br-med-branco.png" alt="BR MED Saúde Corporativa" width={220} height={41} className="h-[1.375rem] w-auto" />
        <span className="text-[0.8125rem] font-medium opacity-90">Admin</span>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/75 px-3 py-1.5 text-[0.8125rem] font-medium hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Painel
          </Link>
          <LogoutButton variant="topo" />
        </div>
      </header>

      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[72rem] flex-col gap-5">
          <h1 className="text-xl font-medium text-[#193B4F] dark:text-foreground sm:text-[1.625rem]">Acessos ao painel</h1>
          {erro ? <p className="rounded-md border border-critico/40 bg-critico/10 px-4 py-2 text-sm text-critico">{erro}</p> : null}
          {!dados ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
            </p>
          ) : (
            <>
              <Secao
                titulo="Grupos"
                descricao="O snapshot do Pipefy não guarda o grupo_id do BR NET, só o nome do grupo. Ligue cada grupo_id ao grupo do snapshot uma vez; o COPSOQ sugere qual é."
              >
                <NovoGrupo gruposSnapshot={dados.gruposSnapshot} onSalvo={carregar} />
                <Tabela
                  vazio="Nenhum grupo cadastrado."
                  cabecalho={["grupo_id", "Grupo no snapshot", "Atualizado", ""]}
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
                    acesso.unidades.length === 0 ? "Todas" : <span title={acesso.unidades.join("\n")}>{acesso.unidades.length} unidade(s)</span>,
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
      </div>
    </main>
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
