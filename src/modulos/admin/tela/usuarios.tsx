"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Check, Loader2, Lock, Pencil, Trash2 } from "lucide-react";

import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { cn } from "@/src/compartilhado/utils";
import { ROTULO_DO_PERFIL, type Escopo, type Perfil, type PerfilDaEquipe, type Permissao } from "@/src/modulos/acesso/perfis";
import { TituloDaPagina } from "@/src/modulos/admin/tela/area";

type Usuario = { email: string; perfil: PerfilDaEquipe; permissoes: Permissao[] | null; criadoPor: string; criadoEm: string };
type Dados = {
  usuarios: Usuario[];
  superAdminsDoEnv: string[];
  escopos: Escopo[];
  padroes: Record<Perfil, Permissao[]>;
  pode: { perfis: PerfilDaEquipe[]; personalizarEscopos: boolean };
};

const data = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const COLUNAS_DA_MATRIZ: Perfil[] = ["super_admin", "account_coordinator", "brmed_member", "client_focal_point", "client_member"];

// Para quem não é super admin, a tela mostra só a diferença entre os dois perfis da equipe, sem escopos.
const O_QUE_CADA_PERFIL_FAZ: Record<PerfilDaEquipe, string> = {
  brmed_member: "Vê o painel dos clientes e a auditoria, e cadastra clientes, sem removê-los.",
  account_coordinator: "Faz tudo o que o Membro BR MED faz e também remove clientes, libera e exclui grupos e cadastra Membros BR MED.",
};

const mesmos = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item) => b.includes(item));

// Escopos agrupados por área, na ordem de ESCOPOS.
function porArea(escopos: Escopo[]) {
  const areas = new Map<Escopo["area"], Escopo[]>();
  for (const escopo of escopos) areas.set(escopo.area, [...(areas.get(escopo.area) ?? []), escopo]);
  return [...areas.entries()];
}

// Equipe BR MED no painel. Coordenador de Contas cadastra Membros BR MED; o super admin cadastra os dois e
// é o único que marca os escopos de cada pessoa. Super admin vem de ALLOWED_EMAILS_NR_01 e não se altera
// aqui. Os clientes (Ponto focal e Membro) entram por Grupos e acessos.
export function Usuarios() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [email, setEmail] = useState("");
  const [perfil, setPerfil] = useState<PerfilDaEquipe | "">("");
  const [marcados, setMarcados] = useState<Permissao[]>([]);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/admin/usuarios", { cache: "no-store" });
    const corpo = (await resposta.json()) as Dados & { error?: string };
    if (!resposta.ok) return setErro(corpo.error ?? "Falha ao carregar.");
    setDados(corpo);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  // Perfil inicial: o primeiro que a pessoa pode cadastrar.
  useEffect(() => {
    if (dados && !perfil && dados.pode.perfis[0]) {
      setPerfil(dados.pode.perfis[0]);
      setMarcados(dados.padroes[dados.pode.perfis[0]]);
    }
  }, [dados, perfil]);

  const limpar = () => {
    setEditando(null);
    setEmail("");
    const inicial = dados?.pode.perfis[0] ?? "";
    setPerfil(inicial);
    setMarcados(inicial && dados ? dados.padroes[inicial] : []);
  };

  const trocarPerfil = (novo: PerfilDaEquipe) => {
    setPerfil(novo);
    if (dados) setMarcados(dados.padroes[novo]);
  };

  const alterar = (usuario: Usuario) => {
    if (!dados) return;
    setEditando(usuario);
    setEmail(usuario.email);
    setPerfil(usuario.perfil);
    setMarcados(usuario.permissoes ?? dados.padroes[usuario.perfil]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const enviar = async (init: RequestInit, url = "/api/admin/usuarios") => {
    setErro(null);
    const resposta = await fetch(url, { ...init, headers: init.body ? { "Content-Type": "application/json" } : undefined });
    if (!resposta.ok) {
      setErro(((await resposta.json().catch(() => ({}))) as { error?: string }).error ?? "Falha ao salvar.");
      return false;
    }
    await carregar();
    return true;
  };

  const salvar = async () => {
    if (!dados || !perfil) return;
    setSalvando(true);
    const corpo = { email: email.trim(), perfil, ...(dados.pode.personalizarEscopos ? { permissoes: marcados } : {}) };
    if (await enviar({ method: "POST", body: JSON.stringify(corpo) })) limpar();
    setSalvando(false);
  };

  const areas = useMemo(() => porArea(dados?.escopos ?? []), [dados]);

  if (!dados) {
    return (
      <div className="mx-auto w-full max-w-[64rem] p-4 sm:p-6 lg:p-8">
        {erro ? <p className="text-sm text-critico">{erro}</p> : <Loader2 className="size-4 animate-spin text-[#767A7B]" />}
      </div>
    );
  }

  const padrao = perfil ? dados.padroes[perfil] : [];
  const personalizado = perfil !== "" && !mesmos(marcados, padrao);
  const podeGerir = (alvo: PerfilDaEquipe) => dados.pode.perfis.includes(alvo);
  // Só o super admin vê e marca escopos; para os demais, a tela fica só com e-mail e perfil.
  const completo = dados.pode.personalizarEscopos;

  return (
    <div className="mx-auto flex w-full max-w-[64rem] flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <TituloDaPagina
        titulo="Usuários BR MED"
        descricao={
          completo
            ? "Equipe da BR MED com acesso à área administrativa. Super admin vem da configuração do servidor (ALLOWED_EMAILS_NR_01). Os clientes entram por Grupos e acessos."
            : "Equipe da BR MED com acesso à área administrativa. Os clientes entram por Grupos e acessos."
        }
      />

      {/* Formulário: cadastrar ou alterar. */}
      <section className="rounded-xl border border-[#DFE0E2] bg-white">
        <div className="border-b border-[#DFE0E2] px-5 py-3">
          <h2 className="text-[15px] font-medium text-[#193B4F]">{editando ? `Alterar ${editando.email}` : "Cadastrar na equipe"}</h2>
        </div>
        <div className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_16rem]">
          <label className="space-y-1.5">
            <span className="text-[13px] font-medium text-[#193B4F]">E-mail</span>
            {editando ? (
              <p className="pt-2 text-sm">{editando.email}</p>
            ) : (
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pessoa@grupobrmed.com.br" />
            )}
          </label>
          <label className="space-y-1.5">
            <span className="text-[13px] font-medium text-[#193B4F]">Perfil</span>
            <select
              value={perfil}
              onChange={(e) => trocarPerfil(e.target.value as PerfilDaEquipe)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {dados.pode.perfis.map((item) => (
                <option key={item} value={item}>
                  {ROTULO_DO_PERFIL[item]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {!completo ? (
          <div className="space-y-1.5 border-t border-[#DFE0E2] px-5 py-4 text-[13px] text-[#767A7B]">
            {(["brmed_member", "account_coordinator"] as const).map((item) => (
              <p key={item}>
                <span className="font-medium text-[#193B4F]">{ROTULO_DO_PERFIL[item]}:</span> {O_QUE_CADA_PERFIL_FAZ[item]}
              </p>
            ))}
          </div>
        ) : null}

        {/* Escopos: só o super admin vê e marca, um a um. */}
        {completo ? (
        <div className="border-t border-[#DFE0E2] px-5 py-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-medium text-[#193B4F]">Escopos</h3>
            <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", personalizado ? "bg-aviso/15 text-[#A05E1E]" : "bg-[#F3F3F3] text-[#767A7B]")}>
              {personalizado ? "Personalizado" : "Padrão do perfil"}
            </span>
            {dados.pode.personalizarEscopos && personalizado ? (
              <button type="button" className="text-[12px] text-[#1F6F9F] hover:underline" onClick={() => setMarcados(padrao)}>
                Voltar ao padrão
              </button>
            ) : null}
            {!dados.pode.personalizarEscopos ? <span className="text-[12px] text-[#9EA2A3]">Só o super admin personaliza escopos.</span> : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {areas.map(([area, escopos]) => (
              <fieldset key={area} className="space-y-1.5">
                <legend className="mb-1 text-[11px] font-medium uppercase tracking-wide text-[#767A7B]">{area}</legend>
                {escopos.map((escopo) => {
                  const ativo = marcados.includes(escopo.id);
                  const travado = !escopo.concedivel || !dados.pode.personalizarEscopos;
                  return (
                    <label key={escopo.id} className={cn("flex gap-2 text-[13px]", travado ? "cursor-default" : "cursor-pointer")}>
                      {escopo.concedivel ? (
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={ativo}
                          disabled={travado}
                          onChange={() => setMarcados(ativo ? marcados.filter((id) => id !== escopo.id) : [...marcados, escopo.id])}
                        />
                      ) : (
                        <Lock className="mt-0.5 size-3.5 shrink-0 text-[#9EA2A3]" />
                      )}
                      <span className={cn(!escopo.concedivel && "text-[#9EA2A3]")}>
                        <span className={cn("font-medium", escopo.concedivel ? "text-[#193B4F]" : "text-[#9EA2A3]")}>{escopo.rotulo}</span>
                        {padrao.includes(escopo.id) !== ativo && escopo.concedivel ? (
                          <span className="ml-1 text-[11px] text-[#A05E1E]">{ativo ? "(além do perfil)" : "(tirado do perfil)"}</span>
                        ) : null}
                        <span className="block text-[12px] text-[#767A7B]">{escopo.descricao}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
        </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-[#DFE0E2] bg-[#F7F7F7] px-5 py-3">
          {erro ? <p className="mr-auto text-xs text-critico">{erro}</p> : null}
          {editando ? (
            <Button type="button" variant="ghost" onClick={limpar}>
              Cancelar
            </Button>
          ) : null}
          <Button type="button" onClick={() => void salvar()} disabled={!email || !perfil || salvando}>
            {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
            Salvar
          </Button>
        </div>
      </section>

      {/* Equipe. */}
      <section className="overflow-hidden rounded-xl border border-[#DFE0E2] bg-white">
        <table className="w-full text-[13px]">
          <thead className="bg-[#F7F7F7] text-left text-[12px] text-[#767A7B]">
            <tr>
              <th className="px-5 py-2 font-medium">E-mail</th>
              <th className="px-3 py-2 font-medium">Perfil</th>
              {completo ? <th className="px-3 py-2 font-medium">Escopos</th> : null}
              <th className="px-3 py-2 font-medium">Cadastrado</th>
              <th className="w-20 px-5 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEFEF]">
            {(completo ? dados.superAdminsDoEnv : []).map((item) => (
              <tr key={`env:${item}`}>
                <td className="px-5 py-2 text-[#193B4F]">{item}</td>
                <td className="px-3 py-2">{ROTULO_DO_PERFIL.super_admin}</td>
                <td className="px-3 py-2 text-[#767A7B]">Todos</td>
                <td className="px-3 py-2 text-[#9EA2A3]">Configuração do servidor</td>
                <td />
              </tr>
            ))}
            {dados.usuarios.map((usuario) => (
              <tr key={usuario.email} className={cn(editando?.email === usuario.email && "bg-[#F2F8FB]")}>
                <td className="px-5 py-2 text-[#193B4F]">{usuario.email}</td>
                <td className="px-3 py-2">{ROTULO_DO_PERFIL[usuario.perfil]}</td>
                {completo ? (
                  <td className="px-3 py-2 text-[#767A7B]">{usuario.permissoes ? `Personalizado (${usuario.permissoes.length})` : "Padrão do perfil"}</td>
                ) : null}
                <td className="px-3 py-2 text-[#767A7B]">
                  {data.format(new Date(usuario.criadoEm))} · {usuario.criadoPor}
                </td>
                <td className="whitespace-nowrap px-5 py-2 text-right">
                  {podeGerir(usuario.perfil) ? (
                    <>
                      <Button variant="ghost" size="icon" aria-label={`Alterar ${usuario.email}`} title="Alterar" onClick={() => alterar(usuario)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ${usuario.email}`}
                        title="Remover"
                        onClick={() => {
                          if (window.confirm(`Remover o acesso de ${usuario.email}?`)) {
                            void enviar({ method: "DELETE" }, `/api/admin/usuarios?email=${encodeURIComponent(usuario.email)}`);
                          }
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Referência: o que cada perfil pode por padrão (só para o super admin). */}
      {completo ? (
      <section className="overflow-hidden rounded-xl border border-[#DFE0E2] bg-white">
        <div className="border-b border-[#DFE0E2] px-5 py-3">
          <h2 className="text-[15px] font-medium text-[#193B4F]">O que cada perfil pode</h2>
          <p className="mt-0.5 text-[12px] text-[#767A7B]">
            Padrão de cada perfil. Os clientes veem só o painel das unidades em que foram cadastrados; o Ponto focal vai receber os recursos exclusivos do cliente.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#F7F7F7] text-[#767A7B]">
              <tr>
                <th className="px-5 py-2 text-left font-medium">Escopo</th>
                {COLUNAS_DA_MATRIZ.map((coluna) => (
                  <th key={coluna} className="px-3 py-2 text-center font-medium">
                    {ROTULO_DO_PERFIL[coluna]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEF]">
              <tr>
                <td className="px-5 py-2 text-[#193B4F]">Ver o próprio painel (unidades cadastradas)</td>
                {COLUNAS_DA_MATRIZ.map((coluna) => (
                  <td key={coluna} className="px-3 py-2 text-center">
                    {coluna === "client_focal_point" || coluna === "client_member" ? <Check className="mx-auto size-4 text-[#2E7D4F]" /> : <span className="text-[#C9CBCC]">—</span>}
                  </td>
                ))}
              </tr>
              {dados.escopos.map((escopo) => (
                <tr key={escopo.id}>
                  <td className="px-5 py-2 text-[#193B4F]">{escopo.rotulo}</td>
                  {COLUNAS_DA_MATRIZ.map((coluna) => (
                    <td key={coluna} className="px-3 py-2 text-center">
                      {dados.padroes[coluna].includes(escopo.id) ? <Check className="mx-auto size-4 text-[#2E7D4F]" /> : <span className="text-[#C9CBCC]">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      ) : null}
    </div>
  );
}
