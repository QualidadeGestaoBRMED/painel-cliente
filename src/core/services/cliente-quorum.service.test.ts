import { describe, expect, it } from "vitest";

import { quorumDoCopsoq } from "@/src/core/services/cliente-quorum.service";

const setor = (setor: string, respostas: number, minimo: number, total = 10) => ({
  setor,
  respostas,
  minimo_requerido: minimo,
  total_colaboradores: total,
  quorum_atingido: respostas >= minimo,
});

describe("quorumDoCopsoq", () => {
  it("conta cada setor só até o próprio mínimo", () => {
    const quorum = quorumDoCopsoq({
      card_id: 1,
      quorum_atingido: false,
      total_vidas: 30,
      total_respostas: 14,
      respostas_por_ghe: {
        "GHE 10": { setores: [setor("Adm", 2, 4)] },
        "GHE 2": { setores: [setor("Produção", 12, 5), setor("Manutenção", 0, 3)] },
      },
    });
    // Produção sobra 7 respostas, mas elas não cobrem Manutenção: 5 + 0 + 2 de 12.
    expect(quorum).toMatchObject({ respostasConsideradas: 7, respostasNecessarias: 12, percentual: 58, atingido: false });
    // GHE em ordem natural: "GHE 2" antes de "GHE 10".
    expect(quorum?.ghes.map((ghe) => [ghe.nome, ghe.respostas, ghe.meta, ghe.atingido])).toEqual([
      ["GHE 2", 12, 8, false],
      ["GHE 10", 2, 4, false],
    ]);
  });

  it("sem meta (convites ainda não carregados) não há quórum para mostrar", () => {
    expect(quorumDoCopsoq({ card_id: 1, quorum_atingido: false, total_vidas: 0, total_respostas: 0, respostas_por_ghe: {} })).toBeNull();
  });
});
