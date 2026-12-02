"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { AlertTriangle, CheckCircle2, Loader2, Plus } from "lucide-react";

import { TituloDaPagina } from "@/src/modulos/admin/tela/area";
import { LINK_DO_CARD, type Achado } from "@/src/modulos/auditoria/dominio";
import { PERFIS_DO_CLIENTE, ROTULO_DO_PERFIL, type PerfilDoCliente, type Permissao } from "@/src/modulos/acesso/perfis";
import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { normalizeText } from "@/src/compartilhado/normalize";
import { cn } from "@/src/compartilhado/utils";

// Grupos e acessos no molde do Django admin: uma lista por modelo (busca, filtro e "Adicionar") e um
// formulário por registro (Salvar, Excluir). O estado da tela fica na URL, então voltar funciona:
//   ?aba=acessos|grupos   lista (com &q= e &filtro=<grupoId> nos acessos)
//   ?usuario=<email>      um usuário cliente e os grupos dele (lista agrupada por e-mail)
//   ?acesso=novo          acesso novo (&email= fixa o e-mail: Adicionar grupo); ?acesso=<email>|<grupoId> edita
//   ?grupo=novo           liberar grupo (com a lista de verificação); ?grupo=<grupoId> mostra o grupo

type Grupo = { grupoId: string; grupoNome: string; atualizadoPor: string; atualizadoEm: string };
type Acesso = { email: string; grupoId: string; perfil: PerfilDoCliente; empresas: string[]; criadoPor: string; criadoEm: string };
type GrupoDoBrNet = { grupoId: string; grupoNome: string; demandas: number };
// `permissoes`: escopos de quem está na tela; cada ação só aparece para quem pode fazê-la.
type Dados = { grupos: Grupo[]; acessos: Acesso[]; disponiveis: GrupoDoBrNet[]; permissoes: Permissao[] };
const pode = (dados: Dados, permissao: Permissao) => dados.permissoes.includes(permissao);
type Empresa = { empresaId: string; nome: string; demandas: number };

const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const chaveDoAcesso = (acesso: Pick<Acesso, "email" | "grupoId">) => `${acesso.email}|${acesso.grupoId}`;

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

const SELECT =
  "h-9 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const LINK = "font-medium text-[#1F6F9F] hover:underline";

function Caixa({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-lg border border-[#DFE0E2] bg-white", className)}>{children}</section>;
}

function Tabela({ cabecalho, linhas, vazio }: { cabecalho: string[]; linhas: ReactNode[][]; vazio: string }) {
  if (linhas.length === 0) return <p className="px-4 py-6 text-sm text-[#767A7B]">{vazio}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className="border-b border-[#DFE0E2] bg-[#F7F7F7] text-left text-[11px] uppercase tracking-wide text-[#767A7B]">
          <tr>
            {cabecalho.map((titulo) => (
              <th key={titulo} className="px-4 py-2 font-medium">
                {titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha, index) => (
            <tr key={index} className="border-b border-[#EFEFEF] last:border-0 even:bg-[#FAFAFA]">
              {linha.map((celula, coluna) => (
                <td key={coluna} className="px-4 py-2 align-top">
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

// Linha do formulário: rótulo à esquerda e campo à direita, com a ajuda embaixo.
function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 border-b border-[#EFEFEF] px-4 py-3 last:border-0 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <span className="pt-2 text-[13px] font-medium text-[#193B4F]">{rotulo}</span>
      <div className="min-w-0">
        {children}
        {ajuda ? <p className="mt-1 text-[12px] text-[#9EA2A3]">{ajuda}</p> : null}
      </div>
    </div>
  );
}

// Barra de envio: Excluir à esquerda, salvar à direita.
function Envio({ excluir, children }: { excluir?: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg border-t border-[#DFE0E2] bg-[#F7F7F7] px-4 py-3">
      {excluir ? (
        <Button type="button" variant="ghost" className="text-critico hover:bg-critico/10 hover:text-critico" onClick={excluir}>
          Excluir
        </Button>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Erro({ texto }: { texto: string | null }) {
  return texto ? <p className="rounded-md border border-critico/40 bg-critico/10 px-4 py-2 text-sm text-critico">{texto}</p> : null;
}

function useNavegar() {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (params: Record<string, string | null>) => {
      const busca = new URLSearchParams();
      for (const [chave, valor] of Object.entries(params)) if (valor) busca.set(chave, valor);
      const texto = busca.toString();
      router.push(texto ? `${pathname}?${texto}` : pathname);
    },
    [router, pathname],
  );
}

// ---------- Acessos ----------

type Usuario = { email: string; acessos: Acesso[] };

// Acessos agrupados por e-mail: um usuário com vários grupos é uma linha só.
function usuariosDe(acessos: Acesso[]): Usuario[] {
  const porEmail = new Map<string, Acesso[]>();
  for (const acesso of acessos) porEmail.set(acesso.email, [...(porEmail.get(acesso.email) ?? []), acesso]);
  return [...porEmail.entries()].map(([email, lista]) => ({ email, acessos: lista })).sort((a, b) => a.email.localeCompare(b.email));
}

function perfisDo(usuario: Usuario) {
  const perfis = [...new Set(usuario.acessos.map((acesso) => acesso.perfil))];
  return perfis.length === 1 ? ROTULO_DO_PERFIL[perfis[0]] : "Varia por grupo";
}

function ListaDeAcessos({ dados }: { dados: Dados }) {
  const params = useSearchParams();
  const navegar = useNavegar();
  const q = params.get("q") ?? "";
  const filtro = params.get("filtro") ?? "";
  const [busca, setBusca] = useState(q);
  useEffect(() => setBusca(q), [q]);

  const nomeDoGrupo = new Map(dados.grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));
  const usuarios = usuariosDe(dados.acessos);
  const porGrupo = new Map<string, number>();
  for (const acesso of dados.acessos) porGrupo.set(acesso.grupoId, (porGrupo.get(acesso.grupoId) ?? 0) + 1);
  const visiveis = usuarios.filter(
    (usuario) =>
      (!filtro || usuario.acessos.some((acesso) => acesso.grupoId === filtro)) && normalizeText(usuario.email).includes(normalizeText(q)),
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
      <Caixa>
        <form
          className="flex flex-wrap items-center gap-2 border-b border-[#DFE0E2] px-4 py-3"
          onSubmit={(evento) => {
            evento.preventDefault();
            navegar({ aba: "acessos", q: busca.trim() || null, filtro: filtro || null });
          }}
        >
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="E-mail" className="h-9 max-w-xs" />
          <Button type="submit" variant="outline" size="sm">
            Pesquisar
          </Button>
          <span className="ml-auto text-[12px] text-[#767A7B]">
            {visiveis.length} de {usuarios.length} usuário(s)
          </span>
        </form>
        <Tabela
          vazio={usuarios.length === 0 ? "Nenhum acesso cadastrado." : "Nenhum usuário com esse filtro."}
          cabecalho={["E-mail", "Grupos", "Perfil", "Último cadastro"]}
          linhas={visiveis.map((usuario) => {
            const ultimo = [...usuario.acessos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];
            return [
              <Link key="e" className={LINK} href={`?usuario=${encodeURIComponent(usuario.email)}`}>
                {usuario.email}
              </Link>,
              usuario.acessos.map((acesso) => nomeDoGrupo.get(acesso.grupoId) ?? acesso.grupoId).join(", "),
              perfisDo(usuario),
              <span key="c" className="text-[#767A7B]">
                {dia.format(new Date(ultimo.criadoEm))} · {ultimo.criadoPor}
              </span>,
            ];
          })}
        />
      </Caixa>

      <Caixa className="h-fit">
        <h3 className="border-b border-[#DFE0E2] px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-[#767A7B]">Filtro: por grupo</h3>
        <ul className="max-h-[28rem] overflow-y-auto py-1 text-[13px]">
          {[{ grupoId: "", grupoNome: "Todos", total: usuarios.length }, ...dados.grupos.map((g) => ({ ...g, total: porGrupo.get(g.grupoId) ?? 0 }))].map(
            (item) => (
              <li key={item.grupoId || "todos"}>
                <button
                  type="button"
                  onClick={() => navegar({ aba: "acessos", q: q || null, filtro: item.grupoId || null })}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-4 py-1.5 text-left hover:bg-[#F7F7F7]",
                    filtro === item.grupoId ? "font-medium text-[#193B4F]" : "text-[#1F6F9F]",
                  )}
                >
                  <span className="truncate">{item.grupoNome}</span>
                  <span className="text-[12px] text-[#9EA2A3]">{item.total}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      </Caixa>
    </div>
  );
}

// Um usuário cliente e os grupos que ele vê, cada um com o perfil e as unidades. Daqui se adiciona outro
// grupo para o mesmo e-mail, se altera ou se tira um deles.
function PaginaDoUsuario({ dados, usuario, onSalvo }: { dados: Dados; usuario: Usuario; onSalvo: () => void }) {
  const navegar = useNavegar();
  const [erro, setErro] = useState<string | null>(null);
  const nomeDoGrupo = new Map(dados.grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));
  const semEste = dados.grupos.filter((grupo) => !usuario.acessos.some((acesso) => acesso.grupoId === grupo.grupoId));

  const remover = async (acesso: Acesso) => {
    const grupo = nomeDoGrupo.get(acesso.grupoId) ?? acesso.grupoId;
    if (!window.confirm(`Tirar o acesso de ${usuario.email} ao grupo ${grupo}?`)) return;
    try {
      await chamar(`/api/admin/acessos?email=${encodeURIComponent(acesso.email)}&grupoId=${encodeURIComponent(acesso.grupoId)}`, { method: "DELETE" });
      onSalvo();
      if (usuario.acessos.length === 1) navegar({ aba: "acessos" });
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  return (
    <div className="space-y-3">
      <Erro texto={erro} />
      <Caixa>
        <div className="flex flex-wrap items-center gap-3 border-b border-[#DFE0E2] px-4 py-3">
          <h2 className="text-[15px] font-medium text-[#193B4F]">Grupos que vê</h2>
          <span className="text-[12px] text-[#767A7B]">{usuario.acessos.length} grupo(s)</span>
          {pode(dados, "adicionar_clientes") && semEste.length > 0 ? (
            <Button asChild size="sm" variant="outline" className="ml-auto">
              <Link href={`?acesso=novo&email=${encodeURIComponent(usuario.email)}`}>
                <Plus className="size-4" />
                Adicionar grupo
              </Link>
            </Button>
          ) : null}
        </div>
        <Tabela
          vazio="Nenhum grupo."
          cabecalho={["Grupo", "Perfil", "Unidades", "Cadastrado", ""]}
          linhas={usuario.acessos.map((acesso) => [
            <Link key="g" className={LINK} href={`?acesso=${encodeURIComponent(chaveDoAcesso(acesso))}`}>
              {nomeDoGrupo.get(acesso.grupoId) ?? acesso.grupoId}
            </Link>,
            ROTULO_DO_PERFIL[acesso.perfil],
            acesso.empresas.length === 0 ? "Todas" : `${acesso.empresas.length} empresa(s)`,
            <span key="c" className="text-[#767A7B]">
              {dia.format(new Date(acesso.criadoEm))} · {acesso.criadoPor}
            </span>,
            pode(dados, "remover_clientes") ? (
              <button key="x" type="button" className="text-[12px] text-critico hover:underline" onClick={() => void remover(acesso)}>
                Tirar
              </button>
            ) : null,
          ])}
        />
      </Caixa>
    </div>
  );
}

// Acesso novo ou edição. Na edição, e-mail e grupo são a chave do registro e ficam travados. Com
// `emailFixo` (Adicionar grupo na página de um usuário), o e-mail já vem e só os grupos que ele ainda não
// tem aparecem. Ao salvar, volta para a página do usuário.
function FormularioDeAcesso({
  dados,
  atual,
  emailFixo,
  onSalvo,
}: {
  dados: Dados;
  atual: Acesso | null;
  emailFixo?: string;
  onSalvo: () => void;
}) {
  const navegar = useNavegar();
  const [email, setEmail] = useState(atual?.email ?? emailFixo ?? "");
  const [grupoId, setGrupoId] = useState(atual?.grupoId ?? "");
  const [perfil, setPerfil] = useState<PerfilDoCliente>(atual?.perfil ?? "membro_cliente");
  const [unidades, setUnidades] = useState<Empresa[] | null>(null);
  // "Todas" vale para o grupo inteiro, inclusive unidades que entrarem depois; marcar uma a uma fixa a lista.
  const [todas, setTodas] = useState(!atual || atual.empresas.length === 0);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set(atual?.empresas ?? []));
  const [filtro, setFiltro] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setUnidades(null);
    if (!grupoId) return;
    let cancelado = false;
    chamar<{ empresas: Empresa[] }>(`/api/admin/grupos/unidades?grupoId=${encodeURIComponent(grupoId)}`)
      .then((r) => !cancelado && setUnidades(r.empresas))
      .catch((error: Error) => !cancelado && setErro(error.message));
    return () => {
      cancelado = true;
    };
  }, [grupoId]);

  const trocarGrupo = (id: string) => {
    setGrupoId(id);
    setTodas(true);
    setMarcadas(new Set());
  };

  const visiveis = useMemo(
    () => (unidades ?? []).filter((unidade) => normalizeText(`${unidade.nome} ${unidade.empresaId}`).includes(normalizeText(filtro))),
    [unidades, filtro],
  );
  // Empresa marcada que saiu do grupo não volta a ser gravada.
  const validas = useMemo(() => new Set((unidades ?? []).map((u) => u.empresaId).filter((id) => marcadas.has(id))), [unidades, marcadas]);

  const alternar = (empresaId: string) => {
    const proximo = new Set(todas ? (unidades ?? []).map((unidade) => unidade.empresaId) : validas);
    if (proximo.has(empresaId)) proximo.delete(empresaId);
    else proximo.add(empresaId);
    setTodas(false);
    setMarcadas(proximo);
  };

  const salvar = async (depois: "lista" | "outro") => {
    setErro(null);
    setSalvando(true);
    try {
      await chamar("/api/admin/acessos", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), grupoId, perfil, empresas: todas ? [] : [...validas] }),
      });
      onSalvo();
      navegar(depois === "outro" ? { acesso: "novo" } : { usuario: email.trim().toLowerCase() });
      if (depois === "outro") {
        setEmail("");
        trocarGrupo("");
      }
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async () => {
    if (!atual || !window.confirm(`Excluir o acesso de ${atual.email}?`)) return;
    try {
      await chamar(`/api/admin/acessos?email=${encodeURIComponent(atual.email)}&grupoId=${encodeURIComponent(atual.grupoId)}`, { method: "DELETE" });
      onSalvo();
      const restam = dados.acessos.filter((acesso) => acesso.email === atual.email && acesso.grupoId !== atual.grupoId).length;
      navegar(restam > 0 ? { usuario: atual.email } : { aba: "acessos" });
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  const pronto = Boolean(email && grupoId && unidades && (todas || validas.size > 0)) && !salvando && pode(dados, "adicionar_clientes");
  const grupoAtual = dados.grupos.find((grupo) => grupo.grupoId === grupoId);
  const jaTem = atual || emailFixo ? 0 : dados.acessos.filter((acesso) => acesso.email === email.trim().toLowerCase()).length;

  return (
    <div className="space-y-3">
      <Erro texto={erro} />
      <Caixa>
        <Campo rotulo="E-mail" ajuda={atual || emailFixo ? undefined : "O cliente entra com a conta Google deste e-mail. Para dar mais um grupo a quem já tem acesso, abra o usuário na lista."}>
          {atual || emailFixo ? (
            <p className="pt-2 text-sm">{atual?.email ?? emailFixo}</p>
          ) : (
            <>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pessoa@cliente.com.br" className="h-9 max-w-md" />
              {jaTem > 0 ? (
                <p className="mt-1 text-[12px] text-[#A05E1E]">
                  Este e-mail já tem acesso a {jaTem} grupo(s).{" "}
                  <Link className={LINK} href={`?usuario=${encodeURIComponent(email.trim().toLowerCase())}`}>
                    Abrir o usuário
                  </Link>{" "}
                  para adicionar um grupo.
                </p>
              ) : null}
            </>
          )}
        </Campo>
        <Campo rotulo="Perfil" ajuda="Ponto focal: contato principal do cliente, que vai receber os recursos exclusivos. Membro: só vê o painel.">
          <select className={SELECT} value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilDoCliente)} disabled={!pode(dados, "adicionar_clientes")}>
            {PERFIS_DO_CLIENTE.map((item) => (
              <option key={item} value={item}>
                {ROTULO_DO_PERFIL[item]}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Grupo">
          {atual ? (
            <p className="pt-2 text-sm">
              {grupoAtual?.grupoNome ?? atual.grupoId} <span className="text-[#9EA2A3]">· {atual.grupoId}</span>
            </p>
          ) : (
            <select className={SELECT} value={grupoId} onChange={(e) => trocarGrupo(e.target.value)}>
              <option value="">---------</option>
              {dados.grupos
                .filter((grupo) => !emailFixo || !dados.acessos.some((acesso) => acesso.email === emailFixo && acesso.grupoId === grupo.grupoId))
                .map((grupo) => (
                  <option key={grupo.grupoId} value={grupo.grupoId}>
                    {grupo.grupoNome} · {grupo.grupoId}
                  </option>
                ))}
            </select>
          )}
        </Campo>
        <Campo rotulo="Unidades" ajuda={grupoId ? "“Todas” inclui as unidades que entrarem no grupo depois." : "Escolha o grupo primeiro."}>
          {grupoId ? (
            <div className="rounded-md border border-[#DFE0E2]">
              <div className="flex flex-wrap items-center gap-3 border-b border-[#DFE0E2] px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={todas}
                    disabled={!unidades}
                    onChange={() => {
                      setTodas((valor) => !valor);
                      setMarcadas(new Set());
                    }}
                  />
                  Todas ({unidades?.length ?? "…"})
                </label>
                {!todas ? <span className="text-xs text-[#767A7B]">{validas.size} marcada(s)</span> : null}
                <Input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar" className="ml-auto h-8 max-w-[14rem]" />
              </div>
              {!unidades ? (
                <p className="flex items-center gap-2 px-3 py-4 text-xs text-[#767A7B]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando unidades…
                </p>
              ) : (
                <ul className="grid max-h-72 gap-x-4 overflow-y-auto px-3 py-2 sm:grid-cols-2">
                  {visiveis.map((unidade) => (
                    <li key={unidade.empresaId}>
                      <label className="flex cursor-pointer items-center gap-2 py-1 text-sm">
                        <input type="checkbox" checked={todas || validas.has(unidade.empresaId)} onChange={() => alternar(unidade.empresaId)} />
                        <span className="truncate" title={`${unidade.nome} · empresa_id ${unidade.empresaId}`}>
                          {unidade.nome}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="pt-2 text-sm text-[#9EA2A3]">—</p>
          )}
        </Campo>
        <Envio excluir={atual && pode(dados, "remover_clientes") ? () => void excluir() : undefined}>
          {!atual && !emailFixo ? (
            <Button type="button" variant="outline" disabled={!pronto} onClick={() => void salvar("outro")}>
              Salvar e adicionar outro
            </Button>
          ) : null}
          <Button type="button" disabled={!pronto} onClick={() => void salvar("lista")}>
            {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
            Salvar
          </Button>
        </Envio>
      </Caixa>
    </div>
  );
}

// ---------- Grupos ----------

function ListaDeGrupos({ dados }: { dados: Dados }) {
  const porGrupo = new Map<string, number>();
  for (const acesso of dados.acessos) porGrupo.set(acesso.grupoId, (porGrupo.get(acesso.grupoId) ?? 0) + 1);
  return (
    <Caixa>
      <p className="border-b border-[#DFE0E2] px-4 py-3 text-[12px] text-[#767A7B]">
        {dados.grupos.length} grupo(s) liberado(s) de {dados.disponiveis.length} com NR-01 no Pipefy. Só os liberados aparecem no painel e na auditoria.
      </p>
      <Tabela
        vazio="Nenhum grupo liberado."
        cabecalho={["Grupo", "grupo_id", "Acessos", "Liberado"]}
        linhas={dados.grupos.map((grupo) => [
          <Link key="g" className={LINK} href={`?grupo=${encodeURIComponent(grupo.grupoId)}`}>
            {grupo.grupoNome}
          </Link>,
          grupo.grupoId,
          porGrupo.get(grupo.grupoId) ?? 0,
          <span key="l" className="text-[#767A7B]">
            {dia.format(new Date(grupo.atualizadoEm))} · {grupo.atualizadoPor}
          </span>,
        ])}
      />
    </Caixa>
  );
}

type Verificacao = { grupoNome: string; unidades: number; achados: Achado[] };

// Liberar grupo, com a lista de verificação: antes de o cliente ver o painel, o suporte confere cada
// pendência do grupo (as mesmas da auditoria) e marca como verificada. O servidor confere de novo ao salvar.
function LiberarGrupo({ dados, onSalvo }: { dados: Dados; onSalvo: () => void }) {
  const navegar = useNavegar();
  const [grupoId, setGrupoId] = useState("");
  const [verificacao, setVerificacao] = useState<Verificacao | null>(null);
  const [verificados, setVerificados] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const liberados = new Set(dados.grupos.map((grupo) => grupo.grupoId));
  const opcoes = dados.disponiveis.filter((grupo) => !liberados.has(grupo.grupoId));

  const verificar = useCallback((id: string) => {
    setVerificacao(null);
    setVerificados(new Set());
    if (!id) return () => {};
    let cancelado = false;
    chamar<Verificacao>(`/api/admin/grupos/verificacao?grupoId=${encodeURIComponent(id)}`)
      .then((r) => !cancelado && setVerificacao(r))
      .catch((error: Error) => !cancelado && setErro(error.message));
    return () => {
      cancelado = true;
    };
  }, []);
  useEffect(() => verificar(grupoId), [grupoId, verificar]);

  const achados = useMemo(
    () => [...(verificacao?.achados ?? [])].sort((a, b) => (a.gravidade === b.gravidade ? a.unidade.localeCompare(b.unidade, "pt-BR") : a.gravidade === "erro" ? -1 : 1)),
    [verificacao],
  );
  const faltam = achados.filter((achado) => !verificados.has(achado.id)).length;

  const alternar = (id: string) => {
    const proximo = new Set(verificados);
    if (proximo.has(id)) proximo.delete(id);
    else proximo.add(id);
    setVerificados(proximo);
  };

  const salvar = async () => {
    setErro(null);
    setSalvando(true);
    try {
      await chamar("/api/admin/grupos", { method: "POST", body: JSON.stringify({ grupoId, verificados: [...verificados] }) });
      onSalvo();
      navegar({ grupo: grupoId });
    } catch (error) {
      setErro((error as Error).message);
      // Pendência nova no servidor: recarrega a lista, mantendo o que já foi marcado e ainda vale.
      const marcados = verificados;
      chamar<Verificacao>(`/api/admin/grupos/verificacao?grupoId=${encodeURIComponent(grupoId)}`)
        .then((r) => {
          setVerificacao(r);
          setVerificados(new Set(r.achados.map((achado) => achado.id).filter((id) => marcados.has(id))));
        })
        .catch(() => {});
    } finally {
      setSalvando(false);
    }
  };

  const erros = achados.filter((achado) => achado.gravidade === "erro").length;

  return (
    <div className="space-y-3">
      <Erro texto={erro} />
      <Caixa>
        <Campo rotulo="Grupo do BR NET" ajuda={'Grupos com demanda NR-01 no Pipefy, pelo registro "DB - BR NET" do card pai.'}>
          <select className={SELECT} value={grupoId} onChange={(e) => setGrupoId(e.target.value)}>
            <option value="">--------- ({opcoes.length} disponíveis)</option>
            {opcoes.map((grupo) => (
              <option key={grupo.grupoId} value={grupo.grupoId}>
                {grupo.grupoNome} · {grupo.grupoId} · {grupo.demandas} demanda(s)
              </option>
            ))}
          </select>
        </Campo>
        <Campo
          rotulo="Lista de verificação"
          ajuda={grupoId ? "O que o cliente veria de errado ou faltando. Corrija no Pipefy ou no COPSOQ e marque cada item como verificado." : "Escolha o grupo primeiro."}
        >
          {!grupoId ? (
            <p className="pt-2 text-sm text-[#9EA2A3]">—</p>
          ) : !verificacao ? (
            <p className="flex items-center gap-2 pt-2 text-sm text-[#767A7B]">
              <Loader2 className="h-4 w-4 animate-spin" /> Conferindo as unidades do grupo…
            </p>
          ) : achados.length === 0 ? (
            <p className="flex items-center gap-2 pt-2 text-sm text-[#2E7D4F]">
              <CheckCircle2 className="h-4 w-4" /> Nenhuma pendência nas {verificacao.unidades} unidade(s). Pode liberar.
            </p>
          ) : (
            <div className="rounded-md border border-[#DFE0E2]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#DFE0E2] bg-[#FFF8EC] px-3 py-2 text-[13px]">
                <AlertTriangle className="h-4 w-4 text-[#A05E1E]" />
                <span className="font-medium text-[#193B4F]">
                  {erros > 0 ? `${erros} erro(s)` : null}
                  {erros > 0 && achados.length > erros ? " e " : null}
                  {achados.length > erros ? `${achados.length - erros} pendência(s)` : null} em {verificacao.unidades} unidade(s)
                </span>
                <span className="ml-auto text-[12px] text-[#767A7B]">
                  {achados.length - faltam} de {achados.length} verificada(s)
                </span>
              </div>
              <ul className="max-h-[26rem] divide-y divide-[#EFEFEF] overflow-y-auto">
                {achados.map((achado) => (
                  <li key={achado.id} className={cn("flex gap-3 px-3 py-2.5", verificados.has(achado.id) && "bg-[#F7F7F7] opacity-70")}>
                    <input
                      type="checkbox"
                      className="mt-1"
                      aria-label={`Verificado: ${achado.titulo} (${achado.unidade})`}
                      checked={verificados.has(achado.id)}
                      onChange={() => alternar(achado.id)}
                    />
                    <div className="min-w-0 text-[13px]">
                      <p>
                        <span
                          className={cn(
                            "mr-2 rounded px-1.5 py-0.5 text-[11px] font-medium uppercase",
                            achado.gravidade === "erro" ? "bg-critico/10 text-critico" : "bg-aviso/15 text-[#A05E1E]",
                          )}
                        >
                          {achado.gravidade === "erro" ? "Erro" : "Pendência"}
                        </span>
                        <span className="font-medium text-[#193B4F]">{achado.titulo}</span>
                      </p>
                      <p className="mt-0.5 text-[#767A7B]">
                        {achado.unidade} · {achado.detalhe}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#9EA2A3]">
                        Onde: {achado.onde}
                        {achado.card ? (
                          <>
                            {" · "}
                            <a className={LINK} href={LINK_DO_CARD(achado.card)} target="_blank" rel="noreferrer">
                              card {achado.card}
                            </a>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Campo>
        <Envio>
          {verificacao && faltam > 0 ? <span className="self-center text-[12px] text-[#767A7B]">Falta(m) {faltam} item(ns) para liberar</span> : null}
          <Button type="button" disabled={!grupoId || !verificacao || faltam > 0 || salvando} onClick={() => void salvar()}>
            {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
            Liberar grupo
          </Button>
        </Envio>
      </Caixa>
    </div>
  );
}

function DetalheDoGrupo({ dados, grupo, onSalvo }: { dados: Dados; grupo: Grupo; onSalvo: () => void }) {
  const navegar = useNavegar();
  const [erro, setErro] = useState<string | null>(null);
  const acessos = dados.acessos.filter((acesso) => acesso.grupoId === grupo.grupoId);

  const excluir = async () => {
    const aviso = acessos.length > 0 ? ` Os ${acessos.length} acesso(s) a este grupo também serão excluídos.` : "";
    if (!window.confirm(`Excluir o grupo ${grupo.grupoNome}?${aviso}`)) return;
    try {
      await chamar(`/api/admin/grupos?grupoId=${encodeURIComponent(grupo.grupoId)}`, { method: "DELETE" });
      onSalvo();
      navegar({ aba: "grupos" });
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  return (
    <div className="space-y-3">
      <Erro texto={erro} />
      <Caixa>
        <Campo rotulo="grupo_id">
          <p className="pt-2 text-sm">{grupo.grupoId}</p>
        </Campo>
        <Campo rotulo="Liberado">
          <p className="pt-2 text-sm">
            {dia.format(new Date(grupo.atualizadoEm))} · {grupo.atualizadoPor}
          </p>
        </Campo>
        <Campo rotulo="Acessos">
          {acessos.length === 0 ? (
            <p className="pt-2 text-sm text-[#9EA2A3]">Nenhum e-mail tem acesso a este grupo.</p>
          ) : (
            <ul className="space-y-1 pt-2 text-sm">
              {acessos.map((acesso) => (
                <li key={acesso.email}>
                  <Link className={LINK} href={`?acesso=${encodeURIComponent(chaveDoAcesso(acesso))}`}>
                    {acesso.email}
                  </Link>{" "}
                  <span className="text-[#9EA2A3]">· {acesso.empresas.length === 0 ? "todas as unidades" : `${acesso.empresas.length} empresa(s)`}</span>
                </li>
              ))}
            </ul>
          )}
        </Campo>
        <Envio excluir={pode(dados, "excluir_grupos") ? () => void excluir() : undefined}>
          <Button type="button" variant="outline" onClick={() => navegar({ aba: "grupos" })}>
            Voltar
          </Button>
        </Envio>
      </Caixa>
    </div>
  );
}

// ---------- Página ----------

function Abas({ aba }: { aba: "acessos" | "grupos" }) {
  return (
    <nav className="mb-4 flex gap-1 border-b border-[#DFE0E2] text-sm">
      {(["acessos", "grupos"] as const).map((item) => (
        <Link
          key={item}
          href={`?aba=${item}`}
          className={cn(
            "-mb-px border-b-2 px-3 py-2",
            aba === item ? "border-[#193B4F] font-medium text-[#193B4F]" : "border-transparent text-[#767A7B] hover:text-[#193B4F]",
          )}
        >
          {item === "acessos" ? "Acessos" : "Grupos"}
        </Link>
      ))}
    </nav>
  );
}

function Migalhas({ itens }: { itens: Array<{ rotulo: string; href?: string }> }) {
  return (
    <p className="mb-2 text-[12px] text-[#767A7B]">
      {itens.map((item, index) => (
        <span key={item.rotulo}>
          {index > 0 ? " › " : ""}
          {item.href ? (
            <Link className="hover:underline" href={item.href}>
              {item.rotulo}
            </Link>
          ) : (
            item.rotulo
          )}
        </span>
      ))}
    </p>
  );
}

export function GruposEAcessos() {
  const params = useSearchParams();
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

  const acessoParam = params.get("acesso");
  const usuarioParam = params.get("usuario");
  const emailFixo = params.get("email") ?? undefined;
  const grupoParam = params.get("grupo");
  const aba = params.get("aba") === "grupos" ? "grupos" : "acessos";
  const vendoGrupo = grupoParam;

  let conteudo: ReactNode;
  if (!dados) {
    conteudo = (
      <p className="flex items-center gap-2 text-sm text-[#767A7B]">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </p>
    );
  } else if (acessoParam) {
    const atual = acessoParam === "novo" ? null : (dados.acessos.find((acesso) => chaveDoAcesso(acesso) === acessoParam) ?? null);
    conteudo =
      acessoParam !== "novo" && !atual ? (
        <Erro texto="Este acesso não existe mais." />
      ) : acessoParam === "novo" && !pode(dados, "adicionar_clientes") ? (
        <Erro texto="Você não pode adicionar clientes." />
      ) : (
        <>
          <Migalhas
            itens={
              atual || emailFixo
                ? [
                    { rotulo: "Acessos", href: "?aba=acessos" },
                    { rotulo: atual?.email ?? emailFixo ?? "", href: `?usuario=${encodeURIComponent(atual?.email ?? emailFixo ?? "")}` },
                    { rotulo: atual ? (dados.grupos.find((grupo) => grupo.grupoId === atual.grupoId)?.grupoNome ?? atual.grupoId) : "Adicionar grupo" },
                  ]
                : [{ rotulo: "Acessos", href: "?aba=acessos" }, { rotulo: "Adicionar acesso" }]
            }
          />
          <TituloDaPagina titulo={atual ? "Alterar acesso" : emailFixo ? "Adicionar grupo" : "Adicionar acesso"} />
          <FormularioDeAcesso key={`${acessoParam}|${emailFixo ?? ""}`} dados={dados} atual={atual} emailFixo={emailFixo} onSalvo={carregar} />
        </>
      );
  } else if (usuarioParam) {
    const usuario = usuariosDe(dados.acessos).find((item) => item.email === usuarioParam);
    conteudo = usuario ? (
      <>
        <Migalhas itens={[{ rotulo: "Acessos", href: "?aba=acessos" }, { rotulo: usuario.email }]} />
        <TituloDaPagina titulo={usuario.email} descricao={`${perfisDo(usuario)} · o cliente entra com a conta Google deste e-mail.`} />
        <PaginaDoUsuario dados={dados} usuario={usuario} onSalvo={carregar} />
      </>
    ) : (
      <Erro texto="Este e-mail não tem mais acesso a nenhum grupo." />
    );
  } else if (vendoGrupo) {
    const grupo = vendoGrupo === "novo" ? null : (dados.grupos.find((item) => item.grupoId === vendoGrupo) ?? null);
    conteudo =
      vendoGrupo === "novo" && !pode(dados, "liberar_grupos") ? (
        <Erro texto="Você não pode liberar grupos." />
      ) : vendoGrupo === "novo" ? (
        <>
          <Migalhas itens={[{ rotulo: "Grupos", href: "?aba=grupos" }, { rotulo: "Liberar grupo" }]} />
          <TituloDaPagina titulo="Liberar grupo" />
          <LiberarGrupo dados={dados} onSalvo={carregar} />
        </>
      ) : grupo ? (
        <>
          <Migalhas itens={[{ rotulo: "Grupos", href: "?aba=grupos" }, { rotulo: grupo.grupoNome }]} />
          <TituloDaPagina titulo={grupo.grupoNome} />
          <DetalheDoGrupo dados={dados} grupo={grupo} onSalvo={carregar} />
        </>
      ) : (
        <Erro texto="Este grupo não está liberado." />
      );
  } else {
    conteudo = (
      <>
        <TituloDaPagina
          titulo="Grupos e acessos"
          descricao="Grupos do BR NET liberados no painel e os e-mails de clientes que veem cada um."
          acoes={
            pode(dados, aba === "acessos" ? "adicionar_clientes" : "liberar_grupos") ? (
              <Button asChild>
                <Link href={aba === "acessos" ? "?acesso=novo" : "?grupo=novo"}>
                  <Plus className="size-4" />
                  {aba === "acessos" ? "Adicionar acesso" : "Liberar grupo"}
                </Link>
              </Button>
            ) : null
          }
        />
        <Abas aba={aba} />
        {aba === "acessos" ? <ListaDeAcessos dados={dados} /> : <ListaDeGrupos dados={dados} />}
      </>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[72rem] flex-col p-4 sm:p-6 lg:p-8">
      <Erro texto={erro} />
      {conteudo}
    </div>
  );
}
