"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, OctagonAlert, Plus, RefreshCw, Search, UserPlus, X } from "lucide-react";

import { TituloDaPagina } from "@/src/modulos/admin/tela/area";
import { LINK_DO_CARD, type Achado } from "@/src/modulos/auditoria/dominio";
import { PERFIS_DO_CLIENTE, type PerfilDoCliente, type Permissao } from "@/src/modulos/acesso/perfis";
import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { normalizeText } from "@/src/compartilhado/normalize";
import { cn } from "@/src/compartilhado/utils";

// Grupos e acessos, a partir do grupo: a lista é de grupos e, dentro de cada um, ficam as pessoas que o
// veem, com as ações sobre elas. Quem chega com um e-mail usa a busca, que mostra os grupos da pessoa.
// O estado da tela fica na URL, então voltar funciona:
//   (sem parâmetro)                 lista de grupos (&q= preenche a busca)
//   ?grupo=novo                     liberar grupo, com a lista de verificação
//   ?grupo=<grupoId>                o grupo e quem o acessa (&aba=pendencias: a auditoria do grupo)
//   ?grupo=<grupoId>&acesso=novo    dar acesso ao grupo; &acesso=<email> altera o acesso dessa pessoa

type Grupo = { grupoId: string; grupoNome: string; atualizadoPor: string; atualizadoEm: string };
type Acesso = { email: string; grupoId: string; perfil: PerfilDoCliente; empresas: string[]; criadoPor: string; criadoEm: string };
type GrupoDoBrNet = { grupoId: string; grupoNome: string; demandas: number };
// `permissoes`: escopos de quem está na tela; cada ação só aparece para quem pode fazê-la.
// `logins`: último login de cada e-mail (quem nunca entrou não aparece).
type Dados = { grupos: Grupo[]; acessos: Acesso[]; disponiveis: GrupoDoBrNet[]; logins: Record<string, string>; permissoes: Permissao[] };
const pode = (dados: Dados, permissao: Permissao) => dados.permissoes.includes(permissao);
type Empresa = { empresaId: string; nome: string; demandas: number };

const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
// Dentro do grupo, o perfil dispensa o "Cliente" do rótulo geral.
const PERFIL: Record<PerfilDoCliente, { rotulo: string; descricao: string }> = {
  client_focal_point: { rotulo: "Ponto focal", descricao: "Contato principal do cliente. Recebe os recursos exclusivos do cliente." },
  client_member: { rotulo: "Membro", descricao: "Acompanha o painel das unidades que você escolher." },
};
const hrefDoGrupo = (grupoId: string) => `?grupo=${encodeURIComponent(grupoId)}`;
const hrefDoAcesso = (grupoId: string, email: string) => `${hrefDoGrupo(grupoId)}&acesso=${encodeURIComponent(email)}`;
const quantas = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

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
function Envio({ excluir, rotuloExcluir = "Excluir", children }: { excluir?: () => void; rotuloExcluir?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg border-t border-[#DFE0E2] bg-[#F7F7F7] px-4 py-3">
      {excluir ? (
        <Button type="button" variant="ghost" className="text-critico hover:bg-critico/10 hover:text-critico" onClick={excluir}>
          {rotuloExcluir}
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

function Vazio({ titulo, texto, acao }: { titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <p className="text-sm font-medium text-[#193B4F]">{titulo}</p>
      <p className="max-w-sm text-[13px] text-[#767A7B]">{texto}</p>
      {acao ? <div className="mt-2">{acao}</div> : null}
    </div>
  );
}

function SeloDoPerfil({ perfil }: { perfil: PerfilDoCliente }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
        perfil === "client_focal_point" ? "bg-[#E6F2F5] text-[#007891]" : "bg-[#F0F1F2] text-[#4F5354]",
      )}
    >
      {PERFIL[perfil].rotulo}
    </span>
  );
}

// ---------- Lista de grupos ----------

// Lista de grupos com uma busca só: pelo nome do grupo ou pelo e-mail de quem o acessa. Quando o texto
// bate com e-mails, as pessoas aparecem embaixo, cada uma com os grupos em que tem acesso.
function ListaDeGrupos({ dados }: { dados: Dados }) {
  const params = useSearchParams();
  const router = useRouter();
  const [busca, setBusca] = useState(params.get("q") ?? params.get("usuario") ?? "");
  const termo = normalizeText(busca.trim());

  const acessosDoGrupo = useMemo(() => {
    const mapa = new Map<string, Acesso[]>();
    for (const acesso of dados.acessos) mapa.set(acesso.grupoId, [...(mapa.get(acesso.grupoId) ?? []), acesso]);
    return mapa;
  }, [dados.acessos]);
  const nomeDoGrupo = new Map(dados.grupos.map((grupo) => [grupo.grupoId, grupo.grupoNome]));

  const grupos = dados.grupos
    .filter(
      (grupo) =>
        !termo ||
        normalizeText(`${grupo.grupoNome} ${grupo.grupoId}`).includes(termo) ||
        (acessosDoGrupo.get(grupo.grupoId) ?? []).some((acesso) => normalizeText(acesso.email).includes(termo)),
    )
    .sort((a, b) => a.grupoNome.localeCompare(b.grupoNome, "pt-BR"));

  const pessoas = useMemo(() => {
    if (!termo) return [];
    const porEmail = new Map<string, Acesso[]>();
    for (const acesso of dados.acessos) {
      if (normalizeText(acesso.email).includes(termo)) porEmail.set(acesso.email, [...(porEmail.get(acesso.email) ?? []), acesso]);
    }
    return [...porEmail.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [dados.acessos, termo]);

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9EA2A3]" aria-hidden />
        <Input
          autoFocus
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar grupo ou e-mail"
          aria-label="Buscar grupo ou e-mail"
          className="h-10 pl-9 pr-9"
        />
        {busca ? (
          <button
            type="button"
            onClick={() => setBusca("")}
            aria-label="Limpar a busca"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#9EA2A3] hover:text-[#193B4F]"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      {pessoas.length > 0 ? (
        <Caixa>
          <h2 className="border-b border-[#DFE0E2] px-4 py-2.5 text-[13px] font-medium text-[#193B4F]">
            {quantas(pessoas.length, "pessoa encontrada", "pessoas encontradas")}
          </h2>
          <ul className="divide-y divide-[#EFEFEF]">
            {pessoas.map(([email, acessos]) => (
              <li key={email} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-[13px]">
                <span className="font-medium text-[#193B4F]">{email}</span>
                <span className="text-[#9EA2A3]">acessa</span>
                {acessos.map((acesso) => (
                  <Link
                    key={acesso.grupoId}
                    href={hrefDoAcesso(acesso.grupoId, acesso.email)}
                    className="rounded-full border border-[#DFE0E2] px-2.5 py-0.5 text-[12px] text-[#1F6F9F] hover:border-[#1F6F9F]"
                  >
                    {nomeDoGrupo.get(acesso.grupoId) ?? acesso.grupoId} · {PERFIL[acesso.perfil].rotulo}
                  </Link>
                ))}
              </li>
            ))}
          </ul>
        </Caixa>
      ) : null}

      <Caixa>
        <p className="border-b border-[#DFE0E2] px-4 py-2.5 text-[12px] text-[#767A7B]">
          {termo
            ? `${quantas(grupos.length, "grupo", "grupos")} de ${dados.grupos.length}`
            : `${quantas(dados.grupos.length, "grupo liberado", "grupos liberados")} de ${dados.disponiveis.length} com NR-01 no Pipefy. Só os liberados aparecem no painel e na auditoria.`}
        </p>
        {grupos.length === 0 ? (
          termo ? (
            <Vazio titulo="Nada encontrado" texto={`Nenhum grupo ou e-mail com “${busca.trim()}”.`} />
          ) : (
            <Vazio
              titulo="Nenhum grupo liberado"
              texto="Libere um grupo do BR NET para o cliente começar a ver o painel."
              acao={
                pode(dados, "release_groups") ? (
                  <Button asChild size="sm">
                    <Link href="?grupo=novo">
                      <Plus className="size-4" /> Liberar grupo
                    </Link>
                  </Button>
                ) : null
              }
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-[#DFE0E2] bg-[#F7F7F7] text-left text-[11px] uppercase tracking-wide text-[#767A7B]">
                <tr>
                  <th className="px-4 py-2 font-medium">Grupo</th>
                  <th className="px-4 py-2 font-medium">Quem acessa</th>
                  <th className="px-4 py-2 font-medium">Ponto focal</th>
                  <th className="px-4 py-2 font-medium">Liberado em</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((grupo) => {
                  const acessos = acessosDoGrupo.get(grupo.grupoId) ?? [];
                  const focais = acessos.filter((acesso) => acesso.perfil === "client_focal_point");
                  return (
                    <tr
                      key={grupo.grupoId}
                      onClick={() => router.push(hrefDoGrupo(grupo.grupoId))}
                      className="cursor-pointer border-b border-[#EFEFEF] last:border-0 hover:bg-[#F4F8FA]"
                    >
                      <td className="px-4 py-2.5">
                        <Link className={LINK} href={hrefDoGrupo(grupo.grupoId)} onClick={(e) => e.stopPropagation()}>
                          {grupo.grupoNome}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        {acessos.length === 0 ? <span className="text-[#A05E1E]">Ninguém ainda</span> : quantas(acessos.length, "pessoa", "pessoas")}
                      </td>
                      <td className="px-4 py-2.5 text-[#4F5354]">
                        {focais.length === 0 ? (
                          <span className="text-[#9EA2A3]">—</span>
                        ) : (
                          <>
                            {focais[0].email}
                            {focais.length > 1 ? <span className="text-[#9EA2A3]"> +{focais.length - 1}</span> : null}
                          </>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[#767A7B]">{dia.format(new Date(grupo.atualizadoEm))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Caixa>
    </div>
  );
}

// ---------- Página do grupo ----------

// O grupo e quem o acessa: perfil, unidades e último login de cada pessoa, com as ações ali mesmo.
function PaginaDoGrupo({ dados, grupo, onSalvo }: { dados: Dados; grupo: Grupo; onSalvo: () => void }) {
  const navegar = useNavegar();
  const params = useSearchParams();
  const aba = params.get("aba") === "pendencias" ? "pendencias" : "pessoas";
  const pendencias = usePendencias(grupo.grupoId);
  const [erro, setErro] = useState<string | null>(null);
  const acessos = dados.acessos
    .filter((acesso) => acesso.grupoId === grupo.grupoId)
    .sort((a, b) => (a.perfil === b.perfil ? a.email.localeCompare(b.email) : a.perfil === "client_focal_point" ? -1 : 1));
  const podeAdicionar = pode(dados, "add_clients");
  const podeRemover = pode(dados, "remove_clients");

  const remover = async (acesso: Acesso) => {
    if (!window.confirm(`Remover o acesso de ${acesso.email} ao grupo ${grupo.grupoNome}? A pessoa deixa de ver o painel deste grupo.`)) return;
    setErro(null);
    try {
      await chamar(`/api/admin/acessos?email=${encodeURIComponent(acesso.email)}&grupoId=${encodeURIComponent(acesso.grupoId)}`, { method: "DELETE" });
      onSalvo();
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  const excluirGrupo = async () => {
    setErro(null);
    try {
      await chamar(`/api/admin/grupos?grupoId=${encodeURIComponent(grupo.grupoId)}`, { method: "DELETE" });
      onSalvo();
      navegar({});
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  const botaoAdicionar = podeAdicionar ? (
    <Button asChild>
      <Link href={`${hrefDoGrupo(grupo.grupoId)}&acesso=novo`}>
        <UserPlus className="size-4" /> Adicionar pessoa
      </Link>
    </Button>
  ) : null;

  const abas = (
    <nav className="flex gap-1 border-b border-[#DFE0E2] text-sm" aria-label="Seções do grupo">
      {(
        [
          ["pessoas", "Pessoas", acessos.length, null],
          ["pendencias", "Pendências", pendencias.achados?.length ?? null, pendencias.achados?.some((achado) => achado.gravidade === "erro") ? "erro" : null],
        ] as const
      ).map(([id, rotulo, total, alerta]) => (
        <Link
          key={id}
          href={id === "pessoas" ? hrefDoGrupo(grupo.grupoId) : `${hrefDoGrupo(grupo.grupoId)}&aba=pendencias`}
          className={cn(
            "-mb-px flex items-center gap-2 border-b-2 px-3 py-2",
            aba === id ? "border-[#193B4F] font-medium text-[#193B4F]" : "border-transparent text-[#767A7B] hover:text-[#193B4F]",
          )}
        >
          {rotulo}
          {total === null ? (
            id === "pendencias" && pendencias.carregando ? <Loader2 className="size-3.5 animate-spin" /> : null
          ) : (
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px] font-medium",
                alerta === "erro" ? "bg-critico/10 text-critico" : id === "pendencias" && total > 0 ? "bg-aviso/15 text-[#A05E1E]" : "bg-[#F0F1F2] text-[#4F5354]",
              )}
            >
              {total}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );

  if (aba === "pendencias") {
    return (
      <div className="space-y-4">
        {abas}
        <PendenciasDoGrupo pendencias={pendencias} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {abas}
      <Erro texto={erro} />
      <Caixa>
        <div className="flex flex-wrap items-center gap-3 border-b border-[#DFE0E2] px-4 py-3">
          <h2 className="text-[15px] font-medium text-[#193B4F]">Quem acessa este grupo</h2>
          <span className="text-[12px] text-[#767A7B]">{quantas(acessos.length, "pessoa", "pessoas")}</span>
          {acessos.length > 0 && podeAdicionar ? (
            <Button asChild size="sm" variant="outline" className="ml-auto">
              <Link href={`${hrefDoGrupo(grupo.grupoId)}&acesso=novo`}>
                <UserPlus className="size-4" /> Adicionar pessoa
              </Link>
            </Button>
          ) : null}
        </div>
        {acessos.length === 0 ? (
          <Vazio
            titulo="Ninguém acessa este grupo ainda"
            texto="Adicione as pessoas do cliente. Cada uma entra no painel com um código enviado para o próprio e-mail."
            acao={botaoAdicionar}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-[#DFE0E2] bg-[#F7F7F7] text-left text-[11px] uppercase tracking-wide text-[#767A7B]">
                <tr>
                  <th className="px-4 py-2 font-medium">E-mail</th>
                  <th className="px-4 py-2 font-medium">Perfil</th>
                  <th className="px-4 py-2 font-medium">Unidades</th>
                  <th className="px-4 py-2 font-medium">Último acesso</th>
                  <th className="px-4 py-2 font-medium">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {acessos.map((acesso) => {
                  const login = dados.logins[acesso.email];
                  return (
                    <tr key={acesso.email} className="border-b border-[#EFEFEF] last:border-0">
                      <td className="px-4 py-2.5 font-medium text-[#193B4F]">{acesso.email}</td>
                      <td className="px-4 py-2.5">
                        <SeloDoPerfil perfil={acesso.perfil} />
                      </td>
                      <td className="px-4 py-2.5 text-[#4F5354]">
                        {acesso.empresas.length === 0 ? "Todas" : quantas(acesso.empresas.length, "unidade", "unidades")}
                      </td>
                      <td className="px-4 py-2.5">
                        {login ? <span className="text-[#4F5354]">{dia.format(new Date(login))}</span> : <span className="text-[#9EA2A3]">Nunca entrou</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        {podeAdicionar ? (
                          <Link className={LINK} href={hrefDoAcesso(grupo.grupoId, acesso.email)}>
                            Alterar
                          </Link>
                        ) : null}
                        {podeRemover ? (
                          <button type="button" className="ml-4 text-critico hover:underline" onClick={() => void remover(acesso)}>
                            Remover
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Caixa>

      {pode(dados, "delete_groups") ? <ExcluirGrupo grupo={grupo} pessoas={acessos.length} onExcluir={excluirGrupo} /> : null}
    </div>
  );
}

// Pendências do grupo (as mesmas regras da auditoria geral), lidas ao abrir a página do grupo.
type Pendencias = { achados: Achado[] | null; unidades: number | null; carregando: boolean; erro: string | null; recarregar: () => void };

function usePendencias(grupoId: string): Pendencias {
  const [estado, setEstado] = useState<Omit<Pendencias, "recarregar">>({ achados: null, unidades: null, carregando: false, erro: null });
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let cancelado = false;
    setEstado((atual) => ({ ...atual, carregando: true, erro: null }));
    chamar<Verificacao>(`/api/admin/grupos/verificacao?grupoId=${encodeURIComponent(grupoId)}`)
      .then((r) => !cancelado && setEstado({ achados: r.achados, unidades: r.unidades, carregando: false, erro: null }))
      .catch((error: Error) => !cancelado && setEstado((atual) => ({ ...atual, carregando: false, erro: error.message })));
    return () => {
      cancelado = true;
    };
  }, [grupoId, versao]);
  return { ...estado, recarregar: () => setVersao((v) => v + 1) };
}

// A auditoria de um grupo só, agrupada pelo tipo de problema: cada um aparece uma vez, com as unidades
// afetadas e o card de cada uma. Erro primeiro, depois o tipo que atinge mais unidades.
const MOSTRAR_DE_INICIO = 5;

function PendenciasDoGrupo({ pendencias }: { pendencias: Pendencias }) {
  const { achados, unidades, carregando, erro, recarregar } = pendencias;
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const porTipo = useMemo(() => {
    const mapa = new Map<string, Achado[]>();
    for (const achado of achados ?? []) mapa.set(achado.codigo, [...(mapa.get(achado.codigo) ?? []), achado]);
    return [...mapa.values()]
      .map((lista) => [...lista].sort((a, b) => a.unidade.localeCompare(b.unidade, "pt-BR")))
      .sort((a, b) => (a[0].gravidade === b[0].gravidade ? b.length - a.length : a[0].gravidade === "erro" ? -1 : 1));
  }, [achados]);

  if (erro) return <Erro texto={erro} />;
  if (!achados) {
    return (
      <p className="flex items-center gap-2 text-sm text-[#767A7B]">
        <Loader2 className="h-4 w-4 animate-spin" /> Conferindo as unidades do grupo…
      </p>
    );
  }
  if (achados.length === 0) {
    return (
      <Caixa>
        <p className="flex items-center gap-2 px-4 py-6 text-sm text-[#2E7D4F]">
          <CheckCircle2 className="h-4 w-4" /> Nenhuma pendência{unidades ? ` nas ${quantas(unidades, "unidade", "unidades")}` : ""}. O cliente vê tudo certo.
        </p>
      </Caixa>
    );
  }
  const erros = achados.filter((achado) => achado.gravidade === "erro").length;
  const afetadas = new Set(achados.map((achado) => achado.unidade)).size;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-[#4F5354]">
          {erros > 0 ? <strong className="font-medium text-critico">{quantas(erros, "erro", "erros")}</strong> : null}
          {erros > 0 && achados.length > erros ? " e " : null}
          {achados.length > erros ? <strong className="font-medium text-[#A05E1E]">{quantas(achados.length - erros, "pendência", "pendências")}</strong> : null}
          {` em ${quantas(afetadas, "unidade", "unidades")}${unidades ? ` de ${unidades}` : ""}, de ${quantas(porTipo.length, "tipo", "tipos")}. Corrija no Pipefy ou no COPSOQ; a lista se atualiza no próximo sync.`}
        </span>
        <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={recarregar} disabled={carregando}>
          <RefreshCw className={cn("size-4", carregando && "animate-spin")} /> Atualizar
        </Button>
      </div>
      {porTipo.map((lista) => {
        const primeiro = lista[0];
        const aberto = abertos.has(primeiro.codigo);
        const visiveis = aberto ? lista : lista.slice(0, MOSTRAR_DE_INICIO);
        return (
          <Caixa key={primeiro.codigo}>
            <div className="flex gap-3 border-b border-[#DFE0E2] px-4 py-3">
              {primeiro.gravidade === "erro" ? (
                <OctagonAlert className="mt-0.5 size-4 shrink-0 text-critico" aria-label="Erro" />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#A05E1E]" aria-label="Pendência" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-[#193B4F]">
                  {primeiro.titulo} <span className="font-normal text-[#767A7B]">· {quantas(lista.length, "unidade", "unidades")}</span>
                </p>
                <p className="mt-0.5 text-[12px] text-[#767A7B]">Onde corrigir: {primeiro.onde}</p>
              </div>
            </div>
            <ul className="divide-y divide-[#EFEFEF]">
              {visiveis.map((achado) => (
                <li key={achado.id} className="flex items-start gap-3 px-4 py-2 text-[13px]">
                  <span className="w-56 shrink-0 truncate font-medium text-[#193B4F]" title={achado.unidade}>
                    {achado.unidade}
                  </span>
                  <span className="min-w-0 flex-1 text-[#767A7B]">{achado.detalhe}</span>
                  {achado.card ? (
                    <a className={cn(LINK, "shrink-0 whitespace-nowrap text-[12px]")} href={LINK_DO_CARD(achado.card)} target="_blank" rel="noreferrer">
                      Abrir card <ExternalLink className="inline size-3" />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
            {lista.length > MOSTRAR_DE_INICIO ? (
              <button
                type="button"
                className="w-full border-t border-[#EFEFEF] px-4 py-2 text-left text-[12px] text-[#1F6F9F] hover:bg-[#F7F7F7]"
                onClick={() =>
                  setAbertos((atual) => {
                    const proximo = new Set(atual);
                    if (aberto) proximo.delete(primeiro.codigo);
                    else proximo.add(primeiro.codigo);
                    return proximo;
                  })
                }
              >
                {aberto ? "Mostrar menos" : `Ver as ${lista.length} unidades`}
              </button>
            ) : null}
          </Caixa>
        );
      })}
    </div>
  );
}

// Excluir fica escondido de propósito: um link discreto no rodapé e, para confirmar, digitar o nome do
// grupo. Um clique por engano não tira o painel de um cliente.
function ExcluirGrupo({ grupo, pessoas, onExcluir }: { grupo: Grupo; pessoas: number; onExcluir: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [excluindo, setExcluindo] = useState(false);
  const confere = nome.trim().toLowerCase() === grupo.grupoNome.trim().toLowerCase();

  if (!aberto) {
    return (
      <div className="flex justify-end pt-6">
        <button type="button" className="text-[12px] text-[#9EA2A3] underline-offset-2 hover:text-[#767A7B] hover:underline" onClick={() => setAberto(true)}>
          Remover este grupo do painel
        </button>
      </div>
    );
  }
  return (
    <Caixa className="mt-6 border-critico/30">
      <div className="space-y-3 px-4 py-4 text-[13px]">
        <p className="font-medium text-[#193B4F]">Tem certeza que deseja remover o grupo {grupo.grupoNome} do painel?</p>
        <p className="text-[#767A7B]">
          O grupo some do painel e da auditoria
          {pessoas > 0 ? `, e ${quantas(pessoas, "pessoa perde", "pessoas perdem")} o acesso` : ""}. Os acessos não voltam se o grupo for liberado de novo.
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="text-[#4F5354]">
            Para confirmar, digite o nome do grupo: <strong className="font-medium text-[#193B4F]">{grupo.grupoNome}</strong>
          </span>
          <Input value={nome} onChange={(e) => setNome(e.target.value)} className="block h-9 max-w-sm" autoFocus aria-label="Nome do grupo" />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setAberto(false);
              setNome("");
            }}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!confere || excluindo}
            className="bg-critico text-white hover:bg-critico/90"
            onClick={() => {
              setExcluindo(true);
              void onExcluir().finally(() => setExcluindo(false));
            }}
          >
            {excluindo ? <Loader2 className="size-4 animate-spin" /> : null}
            Sim, remover o grupo
          </Button>
        </div>
      </div>
    </Caixa>
  );
}

// ---------- Acesso de uma pessoa ao grupo ----------

// Dar acesso ao grupo ou alterar o de alguém. O grupo vem da página de onde se chegou; na alteração, o
// e-mail também fica travado (é a chave do acesso). Ao salvar, volta para o grupo.
function FormularioDeAcesso({ dados, grupo, atual, onSalvo }: { dados: Dados; grupo: Grupo; atual: Acesso | null; onSalvo: () => void }) {
  const navegar = useNavegar();
  const [email, setEmail] = useState(atual?.email ?? "");
  const [perfil, setPerfil] = useState<PerfilDoCliente>(atual?.perfil ?? "client_member");
  const [unidades, setUnidades] = useState<Empresa[] | null>(null);
  // "Todas" vale para o grupo inteiro, inclusive unidades que entrarem depois; marcar uma a uma fixa a lista.
  const [todas, setTodas] = useState(!atual || atual.empresas.length === 0);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set(atual?.empresas ?? []));
  const [filtro, setFiltro] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const grupoId = grupo.grupoId;

  useEffect(() => {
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
  // Empresa marcada que saiu do grupo não volta a ser gravada.
  const validas = useMemo(() => new Set((unidades ?? []).map((u) => u.empresaId).filter((id) => marcadas.has(id))), [unidades, marcadas]);

  const alternar = (empresaId: string) => {
    const proximo = new Set(todas ? (unidades ?? []).map((unidade) => unidade.empresaId) : validas);
    if (proximo.has(empresaId)) proximo.delete(empresaId);
    else proximo.add(empresaId);
    setTodas(false);
    setMarcadas(proximo);
  };

  const digitado = email.trim().toLowerCase();
  const jaNoGrupo = !atual && dados.acessos.some((acesso) => acesso.email === digitado && acesso.grupoId === grupoId);
  const outrosGrupos = dados.acessos
    .filter((acesso) => acesso.email === digitado && acesso.grupoId !== grupoId)
    .map((acesso) => dados.grupos.find((item) => item.grupoId === acesso.grupoId)?.grupoNome ?? acesso.grupoId);

  const salvar = async (depois: "grupo" | "outro") => {
    setErro(null);
    setSalvando(true);
    try {
      await chamar("/api/admin/acessos", {
        method: "POST",
        body: JSON.stringify({ email: digitado, grupoId, perfil, empresas: todas ? [] : [...validas] }),
      });
      onSalvo();
      if (depois === "outro") {
        setFeito(`${digitado} já pode entrar no painel do grupo.`);
        setEmail("");
        setPerfil("client_member");
        setTodas(true);
        setMarcadas(new Set());
        setFiltro("");
      } else {
        navegar({ grupo: grupoId });
      }
    } catch (error) {
      setErro((error as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  const remover = async () => {
    if (!atual || !window.confirm(`Remover o acesso de ${atual.email} ao grupo ${grupo.grupoNome}? A pessoa deixa de ver o painel deste grupo.`)) return;
    try {
      await chamar(`/api/admin/acessos?email=${encodeURIComponent(atual.email)}&grupoId=${encodeURIComponent(grupoId)}`, { method: "DELETE" });
      onSalvo();
      navegar({ grupo: grupoId });
    } catch (error) {
      setErro((error as Error).message);
    }
  };

  const pronto = Boolean(digitado && !jaNoGrupo && unidades && (todas || validas.size > 0)) && !salvando && pode(dados, "add_clients");

  return (
    <div className="space-y-3">
      <Erro texto={erro} />
      {feito ? (
        <p className="flex items-center gap-2 rounded-md border border-[#2E7D4F]/30 bg-[#2E7D4F]/10 px-4 py-2 text-sm text-[#2E7D4F]">
          <CheckCircle2 className="size-4" /> {feito}
        </p>
      ) : null}
      <Caixa>
        <Campo rotulo="E-mail" ajuda={atual ? undefined : "A pessoa entra no painel com um código de 6 dígitos enviado para este e-mail."}>
          {atual ? (
            <p className="pt-2 text-sm font-medium">{atual.email}</p>
          ) : (
            <>
              <Input autoFocus type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pessoa@cliente.com.br" className="h-9 max-w-md" />
              {jaNoGrupo ? (
                <p className="mt-1 text-[12px] text-[#A05E1E]">
                  Este e-mail já acessa o grupo.{" "}
                  <Link className={LINK} href={hrefDoAcesso(grupoId, digitado)}>
                    Alterar o acesso
                  </Link>
                </p>
              ) : outrosGrupos.length > 0 ? (
                <p className="mt-1 text-[12px] text-[#767A7B]">Já acessa também: {outrosGrupos.join(", ")}.</p>
              ) : null}
            </>
          )}
        </Campo>
        <Campo rotulo="Perfil">
          <div className="grid max-w-xl gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Perfil">
            {PERFIS_DO_CLIENTE.map((item) => (
              <label
                key={item}
                className={cn(
                  "flex cursor-pointer gap-2.5 rounded-md border px-3 py-2.5",
                  perfil === item ? "border-[#007891] bg-[#F2F9FB]" : "border-[#DFE0E2] hover:border-[#9EA2A3]",
                )}
              >
                <input
                  type="radio"
                  name="perfil"
                  className="mt-0.5"
                  checked={perfil === item}
                  disabled={!pode(dados, "add_clients")}
                  onChange={() => setPerfil(item)}
                />
                <span>
                  <span className="block text-sm font-medium text-[#193B4F]">{PERFIL[item].rotulo}</span>
                  <span className="block text-[12px] text-[#767A7B]">{PERFIL[item].descricao}</span>
                </span>
              </label>
            ))}
          </div>
        </Campo>
        <Campo rotulo="Unidades" ajuda="“Todas” inclui as unidades que entrarem no grupo depois.">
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
              <Input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar unidades" className="ml-auto h-8 max-w-[14rem]" />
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
        </Campo>
        <Envio excluir={atual && pode(dados, "remove_clients") ? () => void remover() : undefined} rotuloExcluir="Remover acesso">
          <Button type="button" variant="ghost" onClick={() => navegar({ grupo: grupoId })}>
            Cancelar
          </Button>
          {!atual ? (
            <Button type="button" variant="outline" disabled={!pronto} onClick={() => void salvar("outro")}>
              Salvar e adicionar outra
            </Button>
          ) : null}
          <Button type="button" disabled={!pronto} onClick={() => void salvar("grupo")}>
            {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
            {atual ? "Salvar" : "Dar acesso"}
          </Button>
        </Envio>
      </Caixa>
    </div>
  );
}

// ---------- Liberar grupo ----------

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

// ---------- Página ----------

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

  const grupoParam = params.get("grupo");
  const acessoParam = params.get("acesso");
  const raiz = { rotulo: "Grupos e acessos", href: "?" };

  let conteudo: ReactNode;
  if (!dados) {
    conteudo = (
      <p className="flex items-center gap-2 text-sm text-[#767A7B]">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </p>
    );
  } else if (grupoParam === "novo") {
    conteudo = !pode(dados, "release_groups") ? (
      <Erro texto="Você não pode liberar grupos." />
    ) : (
      <>
        <Migalhas itens={[raiz, { rotulo: "Liberar grupo" }]} />
        <TituloDaPagina titulo="Liberar grupo" descricao="Depois de liberar, você cai na página do grupo para adicionar as pessoas do cliente." />
        <LiberarGrupo dados={dados} onSalvo={carregar} />
      </>
    );
  } else if (grupoParam) {
    const grupo = dados.grupos.find((item) => item.grupoId === grupoParam) ?? null;
    if (!grupo) {
      conteudo = (
        <>
          <Migalhas itens={[raiz, { rotulo: grupoParam }]} />
          <Erro texto="Este grupo não está liberado no painel." />
        </>
      );
    } else if (acessoParam) {
      const atual = acessoParam === "novo" ? null : (dados.acessos.find((acesso) => acesso.grupoId === grupo.grupoId && acesso.email === acessoParam) ?? null);
      conteudo =
        acessoParam !== "novo" && !atual ? (
          <>
            <Migalhas itens={[raiz, { rotulo: grupo.grupoNome, href: hrefDoGrupo(grupo.grupoId) }]} />
            <Erro texto="Esta pessoa não acessa mais o grupo." />
          </>
        ) : acessoParam === "novo" && !pode(dados, "add_clients") ? (
          <Erro texto="Você não pode adicionar pessoas." />
        ) : (
          <>
            <Migalhas itens={[raiz, { rotulo: grupo.grupoNome, href: hrefDoGrupo(grupo.grupoId) }, { rotulo: atual ? atual.email : "Adicionar pessoa" }]} />
            <TituloDaPagina titulo={atual ? "Alterar acesso" : "Adicionar pessoa"} descricao={`Grupo ${grupo.grupoNome}`} />
            <FormularioDeAcesso key={`${grupo.grupoId}|${acessoParam}`} dados={dados} grupo={grupo} atual={atual} onSalvo={carregar} />
          </>
        );
    } else {
      conteudo = (
        <>
          <Migalhas itens={[raiz, { rotulo: grupo.grupoNome }]} />
          <TituloDaPagina
            titulo={grupo.grupoNome}
            descricao={`Liberado em ${dia.format(new Date(grupo.atualizadoEm))} por ${grupo.atualizadoPor} · grupo_id ${grupo.grupoId}`}
            acoes={
              pode(dados, "view_client_panels") ? (
                <Button asChild variant="outline">
                  <Link href={`/?grupo=${encodeURIComponent(grupo.grupoId)}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" /> Ver como o cliente
                  </Link>
                </Button>
              ) : null
            }
          />
          <PaginaDoGrupo dados={dados} grupo={grupo} onSalvo={carregar} />
        </>
      );
    }
  } else {
    conteudo = (
      <>
        <TituloDaPagina
          titulo="Grupos e acessos"
          descricao="Os grupos do BR NET liberados no painel. Entre num grupo para ver e gerir quem o acessa."
          acoes={
            pode(dados, "release_groups") ? (
              <Button asChild>
                <Link href="?grupo=novo">
                  <Plus className="size-4" /> Liberar grupo
                </Link>
              </Button>
            ) : null
          }
        />
        {/* Links antigos por e-mail (?usuario=) caem na busca. */}
        <ListaDeGrupos key={params.get("q") ?? params.get("usuario") ?? ""} dados={dados} />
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
