"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2 } from "lucide-react";

import { cn } from "@/src/compartilhado/utils";

import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { TituloDaPagina } from "@/src/modulos/admin/tela/area";
import {
  chaveDaFuncionalidade,
  type DefinicaoDeFuncionalidade,
  type Funcionalidade,
  type MatrizDeFuncionalidades,
} from "@/src/modulos/acesso/funcionalidades";
import type { PerfilDoCliente } from "@/src/modulos/acesso/perfis";
import type { DefinicaoDeRegra, Regras } from "@/src/modulos/regras/dominio";

type Dados = {
  definicoes: DefinicaoDeRegra[];
  valores: Regras;
  padrao: Regras;
  alteracoes: Array<{ chave: string; atualizadoPor: string; atualizadoEm: string }>;
  funcionalidades: { definicoes: DefinicaoDeFuncionalidade[]; matriz: MatrizDeFuncionalidades; padrao: MatrizDeFuncionalidades };
};

const COLUNAS: Array<{ perfil: PerfilDoCliente; rotulo: string }> = [
  { perfil: "client_focal_point", rotulo: "Ponto focal" },
  { perfil: "client_member", rotulo: "Membro" },
];

// O que cada perfil do cliente vê no painel: uma linha por funcionalidade, uma marcação por perfil.
// Cada clique grava na hora. A equipe BR MED vê sempre como o Ponto focal.
function FuncionalidadesDoCliente({ dados, onSalva }: { dados: Dados; onSalva: () => void }) {
  const { definicoes, matriz, padrao } = dados.funcionalidades;
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const alternar = async (id: Funcionalidade, perfil: PerfilDoCliente) => {
    const chave = chaveDaFuncionalidade(id, perfil);
    setSalvando(chave);
    setErro(null);
    const resposta = await fetch("/api/admin/regras/funcionalidades", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ funcionalidade: id, perfil, ligada: !matriz[id][perfil] }),
    });
    setSalvando(null);
    if (!resposta.ok) return setErro(((await resposta.json().catch(() => ({}))) as { error?: string }).error ?? "Falha ao salvar.");
    onSalva();
  };

  return (
    <section className="rounded-xl border border-[#DFE0E2] bg-white">
      <div className="p-5 pb-3">
        <h2 className="text-[15px] font-medium text-[#193B4F]">O que cada perfil do cliente vê</h2>
        <p className="mt-1 text-[13px] text-[#767A7B]">
          Desmarcado, a funcionalidade some do painel daquele perfil e os dados dela deixam de ser enviados. Vale pelo perfil da pessoa em
          cada grupo. A equipe BR MED vê sempre como o Ponto focal.
        </p>
      </div>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-y border-[#DFE0E2] bg-[#F7F7F7] text-left text-[11px] uppercase tracking-wide text-[#767A7B]">
            <th className="px-5 py-2 font-medium">Funcionalidade</th>
            {COLUNAS.map((coluna) => (
              <th key={coluna.perfil} className="w-32 px-3 py-2 text-center font-medium">
                {coluna.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EFEFEF]">
          {definicoes.map((definicao) => (
            <tr key={definicao.id}>
              <td className="px-5 py-3">
                <p className="font-medium text-[#193B4F]">{definicao.rotulo}</p>
                <p className="mt-0.5 text-[12px] text-[#767A7B]">{definicao.descricao}</p>
                <Alteracoes dados={dados} id={definicao.id} />
              </td>
              {COLUNAS.map(({ perfil, rotulo }) => {
                const chave = chaveDaFuncionalidade(definicao.id, perfil);
                const ligada = matriz[definicao.id][perfil];
                return (
                  <td key={perfil} className="px-3 py-3 text-center">
                    <label className="inline-flex cursor-pointer flex-col items-center gap-1">
                      {salvando === chave ? (
                        <Loader2 className="size-4 animate-spin text-[#767A7B]" />
                      ) : (
                        <input
                          type="checkbox"
                          className="size-4 cursor-pointer accent-[#007891]"
                          checked={ligada}
                          disabled={salvando !== null}
                          onChange={() => void alternar(definicao.id, perfil)}
                          aria-label={`${definicao.rotulo} para ${rotulo}`}
                        />
                      )}
                      <span className={cn("text-[11px]", ligada === padrao[definicao.id][perfil] ? "text-[#9EA2A3]" : "font-medium text-[#A05E1E]")}>
                        {ligada === padrao[definicao.id][perfil] ? "padrão" : "alterado"}
                      </span>
                    </label>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {erro ? <p className="px-5 pb-4 text-xs text-critico">{erro}</p> : null}
    </section>
  );
}

// Última alteração da funcionalidade, em qualquer perfil.
function Alteracoes({ dados, id }: { dados: Dados; id: Funcionalidade }) {
  const chaves = COLUNAS.map(({ perfil }) => chaveDaFuncionalidade(id, perfil));
  const ultima = dados.alteracoes
    .filter((item) => chaves.includes(item.chave))
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))[0];
  return ultima ? <p className="mt-1 text-[11px] text-[#9EA2A3]">Alterada em {dataHora(ultima.atualizadoEm)} por {ultima.atualizadoPor}.</p> : null;
}

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

function Regra({ definicao, dados, onSalva }: { definicao: DefinicaoDeRegra; dados: Dados; onSalva: () => void }) {
  const atual = dados.valores[definicao.chave];
  const [texto, setTexto] = useState(String(atual));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => setTexto(String(atual)), [atual]);
  const alteracao = dados.alteracoes.find((item) => item.chave === definicao.chave);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    const resposta = await fetch("/api/admin/regras", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chave: definicao.chave, valor: Number(texto) }),
    });
    setSalvando(false);
    if (!resposta.ok) return setErro(((await resposta.json().catch(() => ({}))) as { error?: string }).error ?? "Falha ao salvar.");
    onSalva();
  };

  return (
    <section className="rounded-xl border border-[#DFE0E2] bg-white p-5">
      <h2 className="text-[15px] font-medium text-[#193B4F]">{definicao.rotulo}</h2>
      <p className="mt-1 text-[13px] text-[#767A7B]">{definicao.descricao}</p>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        <Input type="number" min={1} value={texto} onChange={(evento) => setTexto(evento.target.value)} className="w-32" />
        <Button onClick={() => void salvar()} disabled={salvando || texto === String(atual)}>
          {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
          Salvar
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-[#9EA2A3]">
        {alteracao ? `Alterada em ${dataHora(alteracao.atualizadoEm)} por ${alteracao.atualizadoPor}.` : "Valor padrão."} Padrão:{" "}
        {dados.padrao[definicao.chave]}
      </p>
      {erro ? <p className="mt-2 text-xs text-critico">{erro}</p> : null}
    </section>
  );
}

// Regras do sistema que o super admin ajusta: valem para todos os grupos.
export function RegrasDoSistema() {
  const [dados, setDados] = useState<Dados | null>(null);
  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/admin/regras", { cache: "no-store" });
    if (resposta.ok) setDados((await resposta.json()) as Dados);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <div className="mx-auto flex w-full max-w-[60rem] flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <TituloDaPagina titulo="Regras do sistema" descricao="Parâmetros que valem para todos os grupos. As alterações entram em até 1 minuto." />
      {!dados ? (
        <p className="flex items-center gap-2 text-sm text-[#767A7B]">
          <Loader2 className="size-4 animate-spin" /> Carregando…
        </p>
      ) : (
        <>
          <FuncionalidadesDoCliente dados={dados} onSalva={() => void carregar()} />
          {dados.definicoes.map((definicao) => (
            <Regra key={definicao.chave} definicao={definicao} dados={dados} onSalva={() => void carregar()} />
          ))}
        </>
      )}
    </div>
  );
}
