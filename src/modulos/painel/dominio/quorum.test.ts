import { describe, expect, it } from "vitest";

import { quorumDoCopsoq, setoresPorGhe } from "@/src/modulos/painel/dominio/quorum";

const ghe = (respostas: number, minimo: number, total = 10) => ({
  respostas,
  minimo_requerido: minimo,
  total_colaboradores: total,
  quorum_atingido: respostas >= minimo,
});

describe("quorumDoCopsoq (AEP, por GHE)", () => {
  it("conta cada GHE só até o próprio mínimo, e o atingido vem do COPSOQ", () => {
    const quorum = quorumDoCopsoq({
      avaliacao_id: 1,
      quorum_atingido: false,
      total_vidas: 30,
      total_respostas: 14,
      respostas_por_ghe: { "GHE 10": ghe(2, 4), "GHE 2": ghe(12, 8) },
    });
    // GHE 2 sobra 4 respostas, mas elas não cobrem o GHE 10: 8 + 2 de 12.
    expect(quorum).toMatchObject({ respostasConsideradas: 10, respostasNecessarias: 12, percentual: 83, atingido: false });
    // GHE em ordem natural: "GHE 2" antes de "GHE 10".
    expect(quorum?.ghes.map((item) => [item.nome, item.respostas, item.meta, item.atingido])).toEqual([
      ["GHE 2", 12, 8, true],
      ["GHE 10", 2, 4, false],
    ]);
  });

  it("um GHE com os setores somados no mínimo está atingido (o caso que a visão por setor errava)", () => {
    // CAÇULA - CASTRO FILIAL 5: 8 respostas no GHE 1, mínimo 8, todas de um setor só.
    const quorum = quorumDoCopsoq({ avaliacao_id: 1, quorum_atingido: true, total_vidas: 14, total_respostas: 8, respostas_por_ghe: { "GHE 1": ghe(8, 8, 14) } });
    expect(quorum).toMatchObject({ atingido: true, percentual: 100, ghes: [{ nome: "GHE 1", respostas: 8, meta: 8, atingido: true }] });
  });

  it("sem meta (convites ainda não carregados) não há quórum para mostrar", () => {
    expect(quorumDoCopsoq({ avaliacao_id: 1, quorum_atingido: false, total_vidas: 0, total_respostas: 0, respostas_por_ghe: {} })).toBeNull();
  });
});

describe("setoresPorGhe", () => {
  it("lista cada setor do GHE com respostas sobre o total, e o setor com o nome do GHE vira \"Sem setor\"", () => {
    const setor = (nome: string, respostas: number, total: number) => ({ setor: nome, respostas, total_colaboradores: total });
    expect(
      setoresPorGhe({ respostas_por_ghe: { "GHE 1": { setores: [setor("BALCÃO", 0, 1), setor("ADMINISTRAÇÃO", 8, 13)] }, "GHE 2": { setores: [setor("GHE 2", 3, 5)] } } }),
    ).toEqual({
      "GHE 1": [
        { nome: "ADMINISTRAÇÃO", respostas: 8, colaboradores: 13 },
        { nome: "BALCÃO", respostas: 0, colaboradores: 1 },
      ],
      "GHE 2": [{ nome: "Sem setor", respostas: 3, colaboradores: 5 }],
    });
  });
});

