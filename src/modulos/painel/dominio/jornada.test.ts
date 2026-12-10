import { describe, expect, it } from "vitest";

import type { AepFatos } from "@/src/modulos/painel/dominio/aep-fatos";
import { eventosDaJornada, jornadaDaUnidade } from "@/src/modulos/painel/dominio/jornada";

const agora = new Date("2026-12-02T12:00:00Z").getTime();

function fatos(overrides: Partial<AepFatos> = {}): AepFatos {
  return {
    solicitadaEm: "2026-10-01T12:00:00Z",
    visita: { estado: "em_aberto", data: null, escolhidaEm: null, dataPorConfirmar: false, contradizSemVisita: false },
    questionario: { estado: "em_coleta", enviadoEm: "2026-10-05T12:00:00Z", quorumEm: null, concluidoEm: null, finalizado: false },
    elaboracao: { estado: "aguardando", inicio: null, fim: null, pendencias: [] },
    entrega: { entregue: false, em: null },
    ...overrides,
  };
}

describe("jornadaDaUnidade", () => {
  it("vai da elaboração direto para a AEP entregue, sem apresentação", () => {
    const jornada = jornadaDaUnidade({ fatos: fatos(), quorum: null });
    expect(jornada.etapas.map((etapa) => etapa.id)).toEqual(["solicitacao", "visita", "questionario", "elaboracao", "entrega"]);
    expect(jornada.etapas[0].inicio).toBe("2026-10-01T12:00:00Z");
  });

  it("visita em aberto e coleta aberta são duas pendências do cliente", () => {
    const jornada = jornadaDaUnidade({ fatos: fatos(), quorum: null, desdeDaVisita: "2026-10-03T12:00:00Z" });
    expect(jornada.situacao).toBe("aguardando_cliente");
    expect(jornada.atividades.map((item) => [item.tipo, item.desde])).toEqual([
      ["questionario", "2026-10-05T12:00:00Z"],
      ["visita", "2026-10-03T12:00:00Z"],
    ]);
  });

  it("sem visita, a etapa não aparece", () => {
    const jornada = jornadaDaUnidade({ fatos: fatos({ visita: { estado: "sem_visita", data: null, escolhidaEm: null, dataPorConfirmar: false, contradizSemVisita: false } }), quorum: null });
    expect(jornada.etapas.some((etapa) => etapa.id === "visita")).toBe(false);
  });

  it("entregue fecha a jornada com a data da Demanda Finalizada Cliente", () => {
    const jornada = jornadaDaUnidade({
      fatos: fatos({
        visita: { estado: "feita", data: "2026-10-20T12:00:00Z", escolhidaEm: null, dataPorConfirmar: false, contradizSemVisita: false },
        questionario: { estado: "concluido", enviadoEm: "2026-10-05T12:00:00Z", quorumEm: "2026-10-30T12:00:00Z", concluidoEm: "2026-10-30T12:00:00Z", finalizado: true },
        elaboracao: { estado: "concluida", inicio: "2026-10-30T12:00:00Z", fim: "2026-11-20T12:00:00Z", pendencias: [] },
        entrega: { entregue: true, em: "2026-11-30T18:00:00Z" },
      }),
      quorum: null,
    });
    expect(jornada.situacao).toBe("concluida");
    expect(jornada.entrega).toEqual({ tipo: "entregue", label: "Entregue", data: "2026-11-30T18:00:00Z" });
  });
});

describe("eventosDaJornada", () => {
  it("só os eventos combinados, sem início programado, datas enviadas nem apresentação", () => {
    const eventos = eventosDaJornada(jornadaDaUnidade({ fatos: fatos(), quorum: null }), agora);
    expect(eventos.map((evento) => evento.id).sort()).toEqual(
      [
        "solicitacao",
        "visita-escolha",
        "questionario-disparo",
        "visita-realizada",
        "quorum",
        "elaboracao-inicio",
        "elaboracao-fim",
        "entrega",
      ].sort(),
    );
  });

  it("a escolha da visita é datada pelo preenchimento do campo; sem ele, fica sem registro", () => {
    const visita = { estado: "prevista" as const, data: "2026-12-10T12:00:00Z", escolhidaEm: null, dataPorConfirmar: false, contradizSemVisita: false };
    const semData = eventosDaJornada(jornadaDaUnidade({ fatos: fatos({ visita }), quorum: null }), agora);
    expect(semData.find((evento) => evento.id === "visita-escolha")).toMatchObject({ estado: "feito", data: null, lacuna: "L2", detalhe: "visita em 10/12" });
    const comData = eventosDaJornada(
      jornadaDaUnidade({ fatos: fatos({ visita: { ...visita, escolhidaEm: "2026-11-15T13:00:00Z" } }), quorum: null }),
      agora,
    );
    expect(comData.find((evento) => evento.id === "visita-escolha")).toMatchObject({ data: "2026-11-15T13:00:00Z", fonte: "pipefy" });
  });

  it("o envio do questionário vem do COPSOQ; reenvio é da BR MED e só aparece quando houve", () => {
    const base = jornadaDaUnidade({ fatos: fatos(), quorum: null });
    const semReenvio = eventosDaJornada({ ...base, ultimoEnvioEm: "2026-10-05T12:00:00Z", reenvios: 0 }, agora);
    expect(semReenvio.find((evento) => evento.id === "questionario-disparo")).toMatchObject({ data: "2026-10-05T12:00:00Z", fonte: "copsoq" });
    expect(semReenvio.some((evento) => evento.id === "questionario-reenvios")).toBe(false);

    const comReenvios = eventosDaJornada({ ...base, ultimoEnvioEm: "2026-10-30T12:00:00Z", reenvios: 3 }, agora);
    expect(comReenvios.find((evento) => evento.id === "questionario-reenvios")).toMatchObject({
      responsavel: "brmed",
      estado: "feito",
      data: "2026-10-30T12:00:00Z",
      detalhe: "último de 3 reenvios",
    });
  });

  it("o que ainda falta ao cliente é dito como o que falta, com quantas respostas faltam", () => {
    const quorum = { atingido: false, percentual: 40, respostasConsideradas: 18, respostasNecessarias: 30, totalRespostas: 18, totalColaboradores: 60, ghes: [] };
    const jornada = jornadaDaUnidade({ fatos: fatos(), quorum });
    const eventos = eventosDaJornada(jornada, agora, quorum);
    const escolha = eventos.find((evento) => evento.id === "visita-escolha");
    const doQuorum = eventos.find((evento) => evento.id === "quorum");
    expect(escolha).toMatchObject({ titulo: "Escolher a data da visita", estado: "agora" });
    expect(escolha?.detalhe).toMatch(/^aguardando você/);
    expect(doQuorum).toMatchObject({ titulo: "Atingir o quórum mínimo de respostas", estado: "agora", detalhe: "18 de 30 respostas · faltam 12" });
  });
});
