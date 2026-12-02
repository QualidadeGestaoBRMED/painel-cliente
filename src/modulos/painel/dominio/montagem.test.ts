import { describe, expect, it } from "vitest";

import type { CardDoPipefy } from "@/src/fontes/pipefy/tipos";
import { buildClientePainel, tipoDoFilho } from "@/src/modulos/painel/dominio/montagem";
import { makePesquisa, makeRow } from "@/src/fontes/pipefy/fixtures";

const agora = new Date("2026-12-02T12:00:00Z").getTime();

describe("tipoDoFilho", () => {
  const comCampo = (campo: string, valor: string): CardDoPipefy => ({
    id: "f",
    faseAtual: null,
    criadoEm: null,
    fases: [],
    campos: { [campo]: { valor, preenchidoEm: null } },
  });

  it("o campo Serviço Solicitado manda: filho de RDT com tipoDemanda AEP é RDT", () => {
    expect(tipoDoFilho({ tipoDemanda: "AEP" }, comCampo("servi_o_solicitado_rdt", "RDT (NR1)"))).toBe("RDT");
    expect(tipoDoFilho({ tipoDemanda: "AET" }, comCampo("servi_o_solicitado_mapeamento_psicossocial_nr1", "Mapeamento Psicossocial (NR1)"))).toBe("MAPEAMENTO PSIC.");
  });

  it("AEP ou AET pelo Objetivo da análise, mesmo com o tipoDemanda trocado", () => {
    expect(tipoDoFilho({ tipoDemanda: "AET" }, comCampo("objetivo_da_an_lise", "Avaliação Ergonômica Preliminar – AEP"))).toBe("AEP");
    expect(tipoDoFilho({ tipoDemanda: "AEP" }, comCampo("objetivo_da_an_lise", "Análise Ergonômica do Trabalho – AET"))).toBe("AET");
  });

  it("sem os campos, vale o tipoDemanda", () => {
    expect(tipoDoFilho({ tipoDemanda: "AET" }, undefined)).toBe("AET");
    expect(tipoDoFilho({ tipoDemanda: "OUTROS" }, undefined)).toBe("AEP");
  });
});

describe("buildClientePainel", () => {
  const filhoAep = makeRow({
    id: "filho-aep",
    empresa: "OFFSHORE (ACME)",
    grupoEmpresa: "ACME",
    rootCardId: "pai-1",
    etiqueta: "NR1 - AEP",
    faseAtual: "Agendamento de Visita Externa",
    relatedCopsoqCardIds: ["111"],
  });
  const filhoRdt = makeRow({
    id: "filho-rdt",
    empresa: "OFFSHORE (ACME)",
    grupoEmpresa: "ACME",
    rootCardId: "pai-1",
    etiqueta: "NR1 - RDT",
    tipoDemanda: "AEP",
    faseAtual: "ARQUIVO",
  });
  const pai: CardDoPipefy = { id: "pai-1", faseAtual: null, criadoEm: "2026-10-29T21:02:27Z", fases: [], campos: {} };
  const cardRdt: CardDoPipefy = {
    id: "filho-rdt",
    faseAtual: "ARQUIVO",
    criadoEm: null,
    fases: [],
    campos: { servi_o_solicitado_rdt: { valor: "RDT (NR1)", preenchidoEm: null } },
  };

  it("a unidade é o card pai: solicitação na criação dele, regras no filho da AEP, filho de RDT fora", () => {
    const painel = buildClientePainel({
      rows: [filhoAep, filhoRdt],
      pesquisaItems: [makePesquisa({ id: "111", parentIds: ["pai-1", "filho-aep"] }), makePesquisa({ id: "999", parentIds: [], grupoEmpresa: "ACME" })],
      cards: { "pai-1": pai, "filho-rdt": cardRdt },
      avaliacoes: new Map([["111", { status: "em_andamento", criadaEm: "2026-11-03T17:42:00Z", quorumEm: null }]]),
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    expect(painel.unidades).toHaveLength(1);
    const [unidade] = painel.unidades;
    expect(unidade).toMatchObject({ id: "pai-1", nome: "OFFSHORE", servicoContratado: "AEP", inicio: "2026-10-29T21:02:27Z" });
    expect(unidade.servicos[0].pesquisa).toMatchObject({ id: "111", coletaAberta: true, inicioColeta: "2026-11-03T17:42:00Z" });
    expect(unidade.jornada.atividades.map((item) => item.tipo)).toEqual(["questionario", "visita"]);
  });

  it("unidade só com filho de RDT não entra", () => {
    const painel = buildClientePainel({ rows: [filhoRdt], pesquisaItems: [], cards: { "filho-rdt": cardRdt }, grupo: "ACME", atualizadoEm: null, agora });
    expect(painel.unidades).toHaveLength(0);
  });

  it("card de pesquisa sem avaliação no COPSOQ é erro: o questionário fica como não enviado", () => {
    const painel = buildClientePainel({
      rows: [filhoAep],
      pesquisaItems: [makePesquisa({ id: "111", parentIds: ["pai-1", "filho-aep"] })],
      cards: { "pai-1": pai },
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    const questionario = painel.unidades[0].jornada.etapas.find((etapa) => etapa.id === "questionario");
    expect(questionario).toMatchObject({ status: "pendente", inicio: null });
  });

  it("nome e empresa_id da unidade vêm do registro do BR NET do card pai", () => {
    const painel = buildClientePainel({
      rows: [filhoAep],
      pesquisaItems: [],
      cards: { "pai-1": pai },
      empresas: new Map([
        ["pai-1", { recordId: "r1", grupoId: "3272", grupoNome: "ACME", empresaId: "36213", empresaNome: "OFFSHORE BR (ACME)", cnpj: null }],
      ]),
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    expect(painel.unidades[0]).toMatchObject({ nome: "OFFSHORE BR", empresaId: "36213" });
  });
});
