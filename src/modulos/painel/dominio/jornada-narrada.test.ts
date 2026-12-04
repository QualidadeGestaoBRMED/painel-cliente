import { describe, expect, it } from "vitest";

import { etapasDaJornadaNarradas, proximaViradaDaJornada, tempoPorResponsavel } from "@/src/modulos/painel/dominio/jornada-narrada";
import type { ClienteJornada, ClienteJornadaEtapa } from "@/src/modulos/painel/tipos";

const etapa = (id: ClienteJornadaEtapa["id"], status: ClienteJornadaEtapa["status"], inicio: string | null = null, fim: string | null = null): ClienteJornadaEtapa => ({
  id,
  label: id,
  responsavel: id === "visita" || id === "questionario" ? "cliente" : "brmed",
  status,
  inicio,
  fim,
});

function jornada(parcial: Partial<ClienteJornada>): ClienteJornada {
  return {
    situacao: "aguardando_cliente",
    atividade: null,
    atividades: [],
    acao: "",
    entrega: { tipo: "aguardando", label: "", data: null },
    etapas: [],
    visitaEm: null,
    visitaEscolhidaEm: null,
    quorumEm: null,
    ...parcial,
  };
}

describe("etapasDaJornadaNarradas", () => {
  const emCurso = jornada({
    etapas: [
      etapa("solicitacao", "concluida", "2026-05-15T12:00:00Z", "2026-05-15T12:00:00Z"),
      etapa("visita", "atual"),
      etapa("questionario", "atual", "2026-05-20T12:00:00Z"),
      etapa("elaboracao", "pendente"),
      etapa("entrega", "pendente"),
    ],
  });
  const quorum = { atingido: false, percentual: 40, respostasConsideradas: 4, respostasNecessarias: 10, totalRespostas: 4, totalColaboradores: 20, ghes: [] };

  it("conta o questionário pelo quórum e a visita em aberto como pendência do cliente", () => {
    const [, visita, questionario] = etapasDaJornadaNarradas(emCurso, quorum);
    expect(visita.descricao).toBe("Aguardando você combinar a data com a BR MED.");
    expect(questionario.descricao).toContain("40% do quórum, faltam 6 respostas");
  });

  it("marca a elaboração como bloqueada enquanto visita ou questionário estão abertos", () => {
    const elaboracao = etapasDaJornadaNarradas(emCurso, quorum).find((item) => item.id === "elaboracao")!;
    expect(elaboracao.bloqueada).toBe(true);
    expect(elaboracao.descricao).toBe("Começa quando a visita e o questionário terminarem.");
  });
});

describe("proximaViradaDaJornada", () => {
  it("cita os dois passos do cliente quando visita e questionário estão pendentes", () => {
    const atividades = [
      { tipo: "questionario" as const, etiqueta: "", titulo: "", desde: null },
      { tipo: "visita" as const, etiqueta: "", titulo: "", desde: null },
    ];
    expect(proximaViradaDaJornada(jornada({ atividades }))).toContain("agendar a visita técnica e chegar ao quórum");
  });

  it("sem nada com o cliente, diz o que a BR MED está fazendo", () => {
    expect(proximaViradaDaJornada(jornada({ situacao: "com_brmed", acao: "Elaborando sua AEP" }))).toBe(
      "Elaborando sua AEP. Nenhuma ação é necessária do seu lado neste momento.",
    );
  });
});

describe("tempoPorResponsavel", () => {
  it("soma os dias de cada etapa iniciada para quem está com ela, até hoje se em curso", () => {
    const agora = new Date("2026-05-30T12:00:00Z").getTime();
    const tempo = tempoPorResponsavel(
      jornada({
        etapas: [
          etapa("questionario", "concluida", "2026-05-01T12:00:00Z", "2026-05-11T12:00:00Z"),
          etapa("elaboracao", "atual", "2026-05-11T12:00:00Z"),
          etapa("entrega", "pendente"),
        ],
      }),
      agora,
    );
    expect(tempo).toEqual({ cliente: 10, brmed: 19 });
  });
});

describe("periodoDaEtapa", () => {
  const agora = new Date("2026-06-30T12:00:00Z").getTime();
  it("questionário concluído sem fim termina no quórum", () => {
    const j = jornada({ quorumEm: "2026-05-11T12:00:00Z", etapas: [etapa("questionario", "concluida", "2026-05-01T12:00:00Z")] });
    expect(tempoPorResponsavel(j, agora).cliente).toBe(10);
  });

  it("etapa concluída sem data de fim não conta dias nem estica até hoje", () => {
    const j = jornada({ etapas: [etapa("questionario", "concluida", "2026-05-01T12:00:00Z")] });
    expect(tempoPorResponsavel(j, agora).cliente).toBe(0);
  });
});
