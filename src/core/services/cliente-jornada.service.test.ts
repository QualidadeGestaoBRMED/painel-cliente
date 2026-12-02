import { describe, expect, it } from "vitest";

import type { AepFatos } from "@/src/core/services/aep-fatos.service";
import { eventosDaJornada, jornadaDaUnidade } from "@/src/core/services/cliente-jornada.service";

const agora = new Date("2026-12-02T12:00:00Z").getTime();

function fatos(overrides: Partial<AepFatos> = {}): AepFatos {
  return {
    solicitadaEm: "2026-10-01T12:00:00Z",
    visita: { estado: "em_aberto", data: null, escolhidaEm: null },
    questionario: { estado: "em_coleta", enviadoEm: "2026-10-05T12:00:00Z", quorumEm: null, concluidoEm: null, finalizado: false },
    elaboracao: { estado: "aguardando", inicio: null, fim: null, pendencias: [] },
    entrega: { entregue: false, em: null },
    entregaPrevista: null,
    ...overrides,
  };
}

describe("jornadaDaUnidade", () => {
  it("vai da elaboração direto para a AEP entregue, sem apresentação", () => {
    const jornada = jornadaDaUnidade({ fatos: fatos(), quorum: null, agora });
    expect(jornada.etapas.map((etapa) => etapa.id)).toEqual(["solicitacao", "visita", "questionario", "elaboracao", "entrega"]);
    expect(jornada.etapas[0].inicio).toBe("2026-10-01T12:00:00Z");
  });

  it("visita em aberto e coleta aberta são duas pendências do cliente", () => {
    const jornada = jornadaDaUnidade({ fatos: fatos(), quorum: null, desdeDaVisita: "2026-10-03T12:00:00Z", agora });
    expect(jornada.situacao).toBe("aguardando_cliente");
    expect(jornada.atividades.map((item) => [item.tipo, item.desde])).toEqual([
      ["questionario", "2026-10-05T12:00:00Z"],
      ["visita", "2026-10-03T12:00:00Z"],
    ]);
  });

  it("sem visita, a etapa não aparece", () => {
    const jornada = jornadaDaUnidade({ fatos: fatos({ visita: { estado: "sem_visita", data: null, escolhidaEm: null } }), quorum: null, agora });
    expect(jornada.etapas.some((etapa) => etapa.id === "visita")).toBe(false);
  });

  it("entregue fecha a jornada com a data da Demanda Finalizada Cliente", () => {
    const jornada = jornadaDaUnidade({
      fatos: fatos({
        visita: { estado: "feita", data: "2026-10-20T12:00:00Z", escolhidaEm: null },
        questionario: { estado: "concluido", enviadoEm: "2026-10-05T12:00:00Z", quorumEm: "2026-10-30T12:00:00Z", concluidoEm: "2026-10-30T12:00:00Z", finalizado: true },
        elaboracao: { estado: "concluida", inicio: "2026-10-30T12:00:00Z", fim: "2026-11-20T12:00:00Z", pendencias: [] },
        entrega: { entregue: true, em: "2026-11-30T18:00:00Z" },
      }),
      quorum: null,
      agora,
    });
    expect(jornada.situacao).toBe("concluida");
    expect(jornada.entrega).toEqual({ tipo: "entregue", label: "Entregue", data: "2026-11-30T18:00:00Z" });
  });
});

describe("eventosDaJornada", () => {
  it("só os eventos combinados, sem início programado, datas enviadas nem apresentação", () => {
    const eventos = eventosDaJornada(jornadaDaUnidade({ fatos: fatos(), quorum: null, agora }), agora);
    expect(eventos.map((evento) => evento.id).sort()).toEqual(
      [
        "solicitacao",
        "visita-escolha",
        "questionario-disparo",
        "questionario-lembretes",
        "visita-realizada",
        "quorum",
        "elaboracao-inicio",
        "elaboracao-fim",
        "entrega",
      ].sort(),
    );
  });

  it("a escolha da visita é datada pelo preenchimento do campo; sem ele, fica sem registro", () => {
    const visita = { estado: "prevista" as const, data: "2026-12-10T12:00:00Z", escolhidaEm: null };
    const semData = eventosDaJornada(jornadaDaUnidade({ fatos: fatos({ visita }), quorum: null, agora }), agora);
    expect(semData.find((evento) => evento.id === "visita-escolha")).toMatchObject({ estado: "feito", data: null, lacuna: "L2", detalhe: "visita em 10/12" });
    const comData = eventosDaJornada(
      jornadaDaUnidade({ fatos: fatos({ visita: { ...visita, escolhidaEm: "2026-11-15T13:00:00Z" } }), quorum: null, agora }),
      agora,
    );
    expect(comData.find((evento) => evento.id === "visita-escolha")).toMatchObject({ data: "2026-11-15T13:00:00Z", fonte: "pipefy" });
  });

  it("o envio do questionário vem do COPSOQ e os lembretes do último envio aos colaboradores", () => {
    const jornada = { ...jornadaDaUnidade({ fatos: fatos(), quorum: null, agora }), ultimoEnvioEm: "2026-10-30T12:00:00Z" };
    const eventos = eventosDaJornada(jornada, agora);
    expect(eventos.find((evento) => evento.id === "questionario-disparo")).toMatchObject({ data: "2026-10-05T12:00:00Z", fonte: "copsoq" });
    expect(eventos.find((evento) => evento.id === "questionario-lembretes")).toMatchObject({ data: "2026-10-30T12:00:00Z", fonte: "copsoq" });
  });
});
