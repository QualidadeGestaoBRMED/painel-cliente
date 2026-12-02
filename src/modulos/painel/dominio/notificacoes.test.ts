import { describe, expect, it } from "vitest";

import { notificacoesDoPainel } from "@/src/modulos/painel/dominio/notificacoes";
import { recortarUnidades } from "@/src/modulos/painel/dominio/montagem";
import type { ClientePainel, ClientePesquisa, ClienteUnidade } from "@/src/modulos/painel/tipos";

const agora = new Date("2026-12-01T12:00:00Z").getTime();

function pesquisa(id: string, atingido: boolean): ClientePesquisa {
  return {
    id,
    tipo: "AEP",
    status: "atual",
    faseLabel: "Coleta de respostas",
    coletaAberta: !atingido,
    inicioColeta: null,
    etapas: [],
    quorum: { atingido, percentual: atingido ? 100 : 50, respostasConsideradas: 0, respostasNecessarias: 1, totalRespostas: 0, totalColaboradores: 0, ghes: [] },
  };
}

function unidade(id: string, pesquisaDaUnidade: ClientePesquisa, quorumEm: string | null = null): ClienteUnidade {
  return {
    id,
    nome: `Unidade ${id}`,
    empresaId: `empresa-${id}`,
    status: "em_andamento",
    servicoContratado: "AEP",
    inicio: null,
    etapaAtual: null,
    proximaEtapa: null,
    progresso: 0,
    servicos: [{ tipo: "AEP", label: "AEP", sigla: "AEP", status: "atual", etapas: [], pesquisa: pesquisaDaUnidade }],
    pesquisaEmColeta: pesquisaDaUnidade.coletaAberta ? pesquisaDaUnidade : null,
    jornada: {
      situacao: "com_brmed",
      atividade: null,
      atividades: [],
      acao: "",
      entrega: { tipo: "em_elaboracao", label: "", data: null },
      etapas: [],
      visitaEm: null,
      visitaEscolhidaEm: null,
      quorumEm,
    },
  };
}

const painel = (unidades: ClienteUnidade[]): ClientePainel => ({ grupo: "ACME", atualizadoEm: null, unidades });

describe("recortarUnidades", () => {
  it("deixa só as unidades das empresas do acesso, e todas quando o acesso não lista nenhuma", () => {
    const todas = painel([unidade("1", pesquisa("10", false)), unidade("2", pesquisa("20", false))]);
    expect(recortarUnidades(todas, ["empresa-2"]).unidades.map((item) => item.id)).toEqual(["2"]);
    expect(recortarUnidades(todas, []).unidades).toHaveLength(2);
  });
});

describe("notificacoesDoPainel", () => {
  it("avisa o quórum atingido nos últimos 30 dias, com a data do COPSOQ", () => {
    const itens = notificacoesDoPainel(
      painel([unidade("1", pesquisa("10", true)), unidade("2", pesquisa("20", true)), unidade("3", pesquisa("30", false))]),
      new Map([
        ["10", "2026-11-28T10:00:00Z"],
        ["20", "2026-09-01T10:00:00Z"],
        ["30", null],
      ]),
      agora,
    );
    expect(itens).toEqual([{ id: "quorum:10", tipo: "quorum", unidadeId: "1", unidade: "Unidade 1", em: "2026-11-28T10:00:00Z" }]);
  });

  it("sem a pesquisa no COPSOQ, usa o fim da coleta do snapshot; sem data, não avisa", () => {
    const itens = notificacoesDoPainel(
      painel([unidade("1", pesquisa("10", true), "2026-11-30T10:00:00Z"), unidade("2", pesquisa("20", true))]),
      new Map(),
      agora,
    );
    expect(itens.map((item) => item.id)).toEqual(["quorum:10"]);
  });
});
