"use client";

import { useCallback, useEffect, useState } from "react";

import { Loader2 } from "lucide-react";

import { Button } from "@/src/compartilhado/ui/button";
import { Input } from "@/src/compartilhado/ui/input";
import { TituloDaPagina } from "@/src/modulos/admin/tela/area";
import type { DefinicaoDeRegra, Regras } from "@/src/modulos/regras/dominio";

type Dados = {
  definicoes: DefinicaoDeRegra[];
  valores: Regras;
  padrao: Regras;
  alteracoes: Array<{ chave: string; atualizadoPor: string; atualizadoEm: string }>;
};

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

function Regra({ definicao, dados, onSalva }: { definicao: DefinicaoDeRegra; dados: Dados; onSalva: () => void }) {
  const atual = dados.valores[definicao.chave];
  const comoTexto = (valor: Regras[keyof Regras]) => (Array.isArray(valor) ? valor.join("\n") : String(valor));
  const [texto, setTexto] = useState(comoTexto(atual));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => setTexto(comoTexto(atual)), [atual]);
  const alteracao = dados.alteracoes.find((item) => item.chave === definicao.chave);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    const valor = definicao.tipo === "numero" ? Number(texto) : texto.split(/[\s,;]+/).filter(Boolean);
    const resposta = await fetch("/api/admin/regras", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chave: definicao.chave, valor }),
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
        {definicao.tipo === "numero" ? (
          <Input type="number" min={1} value={texto} onChange={(evento) => setTexto(evento.target.value)} className="w-32" />
        ) : (
          <textarea
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            rows={5}
            placeholder="um e-mail por linha"
            className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 font-mono text-[13px]"
          />
        )}
        <Button onClick={() => void salvar()} disabled={salvando || texto === comoTexto(atual)}>
          {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
          Salvar
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-[#9EA2A3]">
        {alteracao ? `Alterada em ${dataHora(alteracao.atualizadoEm)} por ${alteracao.atualizadoPor}.` : "Valor padrão."} Padrão:{" "}
        {comoTexto(dados.padrao[definicao.chave]).replaceAll("\n", ", ")}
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
        dados.definicoes.map((definicao) => <Regra key={definicao.chave} definicao={definicao} dados={dados} onSalva={() => void carregar()} />)
      )}
    </div>
  );
}
