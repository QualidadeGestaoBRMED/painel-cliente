import { describe, expect, it } from "vitest";

import { proximaAcaoDoGrupo, resumoDoGrupo, sinteseDoGrupo } from "@/src/modulos/painel/dominio/informativo-grupo";
import type { ClienteAtividade, ClienteSituacao, ClienteUnidade } from "@/src/modulos/painel/tipos";

function unidade(nome: string, situacao: ClienteSituacao, atividades: ClienteAtividade[] = [], quorum?: { percentual: number; necessarias: number; consideradas: number; atingido?: boolean }): ClienteUnidade {
  return {
    id: nome,
    nome,
    jornada: { situacao, atividades, atividade: atividades[0] ?? null, acao: "", entrega: { tipo: "aguardando", label: "", data: null }, etapas: [], visitaEm: null, visitaEscolhidaEm: null, quorumEm: null },
    pesquisaEmColeta: quorum
      ? ({
          coletaAberta: true,
          quorum: { atingido: Boolean(quorum.atingido), percentual: quorum.percentual, respostasNecessarias: quorum.necessarias, respostasConsideradas: quorum.consideradas, totalRespostas: 0, totalColaboradores: 0, ghes: [] },
        } as unknown as ClienteUnidade["pesquisaEmColeta"])
      : null,
    servicos: [],
  } as unknown as ClienteUnidade;
}

const visita = (desde: string): ClienteAtividade => ({ tipo: "visita", etiqueta: "", titulo: "", desde });
const questionario = (desde: string): ClienteAtividade => ({ tipo: "questionario", etiqueta: "", titulo: "", desde });

describe("resumoDoGrupo", () => {
  const agora = new Date("2026-06-30T12:00:00Z").getTime();
  const unidades = [
    unidade("Entregue", "concluida"),
    unidade("Com BR MED", "com_brmed"),
    unidade("Sem quórum", "aguardando_cliente", [questionario("2026-06-10T12:00:00Z")], { percentual: 40, necessarias: 10, consideradas: 4 }),
    unidade("Sem visita", "aguardando_cliente", [visita("2026-05-31T12:00:00Z")]),
  ];

  it("conta por situação, separa as pendências e acha a mais antiga", () => {
    const resumo = resumoDoGrupo(unidades, agora);
    expect([resumo.total, resumo.entregues, resumo.comVoce, resumo.comBrmed]).toEqual([4, 1, 2, 1]);
    expect(resumo.questionarios[0]).toMatchObject({ percentual: 40, faltam: 6 });
    expect(resumo.visitas.map((item) => item.unidade.nome)).toEqual(["Sem visita"]);
    expect(resumo.maisAntigaDias).toBe(30);
  });

  it("ordena a tabela com o que depende do cliente primeiro e as entregues por último", () => {
    expect(resumoDoGrupo(unidades, agora).unidades.map((item) => item.nome)).toEqual(["Sem quórum", "Sem visita", "Com BR MED", "Entregue"]);
  });

  it("resume em uma frase e aponta as duas ações do cliente", () => {
    const resumo = resumoDoGrupo(unidades, agora);
    expect(sinteseDoGrupo(resumo)).toMatchObject({ texto: "1 de 4", destaque: "AEPs entregues." });
    expect(sinteseDoGrupo(resumo).lead).toBe("Das demais, 2 unidades dependem de você; 1 está com a BR MED.");
    expect(proximaAcaoDoGrupo(resumo).texto).toBe("Agende 1 visita técnica e mobilize a equipe em 1 unidade sem quórum.");
  });
});
