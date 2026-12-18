import { describe, expect, it } from "vitest";

import { makePesquisa, makeRow } from "@/src/fontes/pipefy/fixtures";
import type { StatusCopsoq } from "@/src/fontes/copsoq/tipos";
import type { CardDoPipefy } from "@/src/fontes/pipefy/tipos";
import { auditarGrupo, demandasSemGrupo, pendenciasNaoVerificadas, saudeDosDados } from "@/src/modulos/auditoria/dominio";
import { analisarGrupo } from "@/src/modulos/painel/dominio/montagem";
import { REGRAS_PADRAO } from "@/src/modulos/regras/dominio";

const agora = new Date("2026-12-02T12:00:00Z").getTime();
const card = (id: string, extra: Partial<CardDoPipefy> = {}): CardDoPipefy => ({ id, faseAtual: null, criadoEm: null, fases: [], campos: {}, ...extra });
const campo = (valor: string) => ({ valor, preenchidoEm: null });

function grupo({
  filhoCriadoEm = "2026-11-01T12:00:00Z",
  fase = "Agendamento de Visita Externa",
  avaliacao = true,
  status = "em_andamento" as StatusCopsoq,
} = {}) {
  const filho = makeRow({ id: "filho", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1 - AEP", faseAtual: fase, relatedCopsoqCardIds: ["111"] });
  return analisarGrupo({
    rows: [filho],
    pesquisaItems: [makePesquisa({ id: "111", parentIds: ["pai", "filho"] })],
    cards: {
      pai: card("pai", { criadoEm: "2026-10-01T12:00:00Z" }),
      filho: card("filho", {
        faseAtual: fase,
        criadoEm: filhoCriadoEm,
        fases: [{ nome: "Agendamento de Visita Externa", entrada: "2026-10-02T12:00:00Z", ultimaEntrada: null, saida: null }],
        campos: { objetivo_da_an_lise: campo("Avaliação Ergonômica Preliminar – AEP") },
      }),
    },
    avaliacoes: avaliacao ? new Map([["111", { status, criadaEm: "2026-10-05T12:00:00Z", quorumEm: null }]]) : new Map(),
    grupo: "ACME",
    atualizadoEm: null,
    agora,
  });
}

const codigos = (analise: ReturnType<typeof grupo>) => auditarGrupo(analise, REGRAS_PADRAO, agora).map((achado) => achado.codigo);

describe("auditarGrupo", () => {
  it("aponta a visita sem data há mais que o alerta e o card de pesquisa sem avaliação no COPSOQ", () => {
    expect(codigos(grupo())).toEqual(["visita_em_aberto"]);
    expect(codigos(grupo({ avaliacao: false }))).toEqual(["pesquisa_sem_avaliacao", "visita_em_aberto"]);
  });

  it("coleta encerrada sem data de quórum não é pendência (o painel explica no trecho do questionário)", () => {
    expect(codigos(grupo({ status: "em_avaliacao" }))).not.toContain("coleta_sem_data_de_fim");
    expect(codigos(grupo({ status: "em_avaliacao" })).some((codigo) => codigo.includes("quorum"))).toBe(false);
  });

  it("filho criado antes do pai é erro de relação", () => {
    expect(codigos(grupo({ filhoCriadoEm: "2026-06-16T19:24:58Z" }))).toContain("filho_antes_do_pai");
  });
});

describe("saudeDosDados", () => {
  it("snapshot mais velho que o alerta é erro; sem lastTimeIn e filled_at, pendências", () => {
    const achados = saudeDosDados({ atualizadoEm: "2026-12-02T04:26:00Z", analises: [grupo()] }, REGRAS_PADRAO, agora);
    expect(achados.map((achado) => achado.codigo)).toEqual(["snapshot_atrasado", "sem_last_time_in", "sem_filled_at"]);
  });
});

describe("demandasSemGrupo", () => {
  it("demanda sem empresa do BR NET é erro, com o card pai para corrigir", () => {
    const [semCampo, semGroupId] = demandasSemGrupo([
      { pai: "123", temEmpresa: false },
      { pai: "456", temEmpresa: true },
    ]);
    expect(semCampo).toMatchObject({ gravidade: "erro", codigo: "pai_sem_grupo", card: "123" });
    expect(semGroupId.detalhe).toContain("group_id");
  });
});

describe("pendenciasNaoVerificadas", () => {
  it("barra a liberação enquanto houver pendência atual sem verificação, inclusive uma nova", () => {
    const achados = auditarGrupo(grupo({ avaliacao: false }), REGRAS_PADRAO, agora);
    const ids = achados.map((achado) => achado.id);
    expect(pendenciasNaoVerificadas(achados, ids)).toEqual([]);
    expect(pendenciasNaoVerificadas(achados, ids.slice(1)).map((achado) => achado.id)).toEqual([ids[0]]);
    expect(pendenciasNaoVerificadas(achados, ["id-que-nao-existe-mais"])).toHaveLength(achados.length);
  });
});

describe("visita com data no futuro e AEP concluída", () => {
  it("é pendência, com o card filho para lançar a data real", () => {
    const filho = makeRow({ id: "filho", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1 - AEP" });
    const analise = analisarGrupo({
      rows: [filho],
      pesquisaItems: [],
      cards: {
        pai: card("pai", { criadoEm: "2026-10-01T12:00:00Z" }),
        filho: card("filho", {
          criadoEm: "2026-10-02T12:00:00Z",
          // Elaboração concluída: passou pela próxima área com o laudo, o documento e o relatório da visita.
          fases: [{ nome: "Enviar Demandas para a Próxima Área (Segurança do Trabalho)", entrada: "2026-11-28T15:00:00Z", ultimaEntrada: null, saida: null }],
          campos: {
            objetivo_da_an_lise: campo("Avaliação Ergonômica Preliminar – AEP"),
            informar_data_da_realiza_o_da_visita: campo("10 de Dezembro de 2026, 09:00"),
            laudo_copsoq_aep: campo("https://app.pipefy.com/storage/laudo.pdf"),
            documento_seguran_a_pdf: campo("https://app.pipefy.com/storage/doc.pdf"),
            anexar_relat_rio_elaborado: campo("https://app.pipefy.com/storage/relatorio.pdf"),
          },
        }),
      },
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    const achado = auditarGrupo(analise, REGRAS_PADRAO, agora).find((item) => item.codigo === "visita_sem_data_real");
    expect(achado).toMatchObject({ gravidade: "pendencia", card: "filho" });
  });
});

describe("card filho arquivado", () => {
  const analisar = (fases: Array<{ nome: string; entrada: string; ultimaEntrada: null; saida: null }>, avaliacao: boolean) => {
    const filho = makeRow({ id: "filho", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1 - AEP", faseAtual: "ARQUIVO", relatedCopsoqCardIds: avaliacao ? ["111"] : [] });
    return analisarGrupo({
      rows: [filho],
      pesquisaItems: avaliacao ? [makePesquisa({ id: "111", parentIds: ["filho"] })] : [],
      cards: {
        pai: card("pai", { criadoEm: "2026-10-01T12:00:00Z" }),
        filho: card("filho", { faseAtual: "ARQUIVO", criadoEm: "2026-10-02T12:00:00Z", fases, campos: { objetivo_da_an_lise: campo("Avaliação Ergonômica Preliminar – AEP") } }),
      },
      avaliacoes: avaliacao ? new Map([["111", { status: "finalizado", criadaEm: "2026-10-05T12:00:00Z", quorumEm: "2026-10-30T12:00:00Z" }]]) : new Map(),
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
  };

  it("sem ter começado: fora do painel e erro na auditoria", () => {
    const analise = analisar([], false);
    expect(analise.unidades[0].unidade).toBeNull();
    expect(auditarGrupo(analise, REGRAS_PADRAO, agora).map((achado) => achado.codigo)).toEqual(["arquivado_sem_inicio"]);
  });

  it("no meio do processo: fora do painel e pendência na auditoria", () => {
    const analise = analisar([{ nome: "Agendamento de Visita Externa", entrada: "2026-10-03T12:00:00Z", ultimaEntrada: null, saida: null }], true);
    expect(analise.unidades[0].unidade).toBeNull();
    expect(auditarGrupo(analise, REGRAS_PADRAO, agora).map((achado) => achado.codigo)).toEqual(["arquivado_sem_entrega"]);
  });

  it("depois de entregue: segue no painel como concluída", () => {
    const analise = analisar([{ nome: "Demanda Finalizada Cliente", entrada: "2026-11-30T18:00:00Z", ultimaEntrada: null, saida: null }], true);
    expect(analise.unidades[0].unidade?.jornada.situacao).toBe("concluida");
  });
});

describe("card pai sem card filho", () => {
  it("aparece como não iniciada, sem pendência para o cliente, e a auditoria lista", () => {
    // O snapshot traz o pai sem filho como uma linha dele mesmo, em fase de visita.
    const pai = makeRow({ id: "pai", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1", faseAtual: "Agendamento de Visita Externa" });
    const analise = analisarGrupo({
      rows: [pai],
      pesquisaItems: [],
      cards: { pai: card("pai", { faseAtual: "Agendamento de Visita Externa", criadoEm: "2026-10-01T12:00:00Z" }) },
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    const unidade = analise.unidades[0].unidade;
    expect(unidade).toMatchObject({ status: "a_iniciar", servicos: [], inicio: "2026-10-01T12:00:00Z" });
    expect(unidade?.jornada).toMatchObject({ situacao: "nao_iniciada", atividades: [] });
    expect(auditarGrupo(analise, REGRAS_PADRAO, agora).map((achado) => achado.codigo)).toEqual(["demanda_sem_filho"]);
  });

  it("arquivado: sai do painel e a auditoria lista como demanda cancelada", () => {
    const pai = makeRow({ id: "pai", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1", faseAtual: "ARQUIVO" });
    const analise = analisarGrupo({
      rows: [pai],
      pesquisaItems: [],
      cards: { pai: card("pai", { faseAtual: "ARQUIVO", criadoEm: "2026-10-01T12:00:00Z" }) },
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    expect(analise.unidades[0].unidade).toBeNull();
    expect(auditarGrupo(analise, REGRAS_PADRAO, agora).map((achado) => achado.codigo)).toEqual(["pai_arquivado_sem_filho"]);
  });

  it("arquivado só na linha do sync, sem o card no snapshot: também sai do painel", () => {
    const pai = makeRow({ id: "pai", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1", faseAtual: "ARQUIVO" });
    const analise = analisarGrupo({ rows: [pai], pesquisaItems: [], cards: {}, grupo: "ACME", atualizadoEm: null, agora });
    expect(analise.unidades[0].unidade).toBeNull();
  });
});
