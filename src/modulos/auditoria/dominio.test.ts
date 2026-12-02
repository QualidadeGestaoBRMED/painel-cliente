import { describe, expect, it } from "vitest";

import { makePesquisa, makeRow } from "@/src/fontes/pipefy/fixtures";
import type { CardDoPipefy } from "@/src/fontes/pipefy/tipos";
import { auditarGrupo, demandasSemGrupo, saudeDosDados } from "@/src/modulos/auditoria/dominio";
import { analisarGrupo, buildClientePainel } from "@/src/modulos/painel/dominio/montagem";
import { REGRAS_PADRAO } from "@/src/modulos/regras/dominio";

const agora = new Date("2026-12-02T12:00:00Z").getTime();
const card = (id: string, extra: Partial<CardDoPipefy> = {}): CardDoPipefy => ({ id, faseAtual: null, criadoEm: null, fases: [], campos: {}, ...extra });
const campo = (valor: string) => ({ valor, preenchidoEm: null });

function grupo({ emailPai = "cliente@acme.com", filhoCriadoEm = "2026-11-01T12:00:00Z", fase = "Agendamento de Visita Externa", avaliacao = true } = {}) {
  const filho = makeRow({ id: "filho", empresa: "OFFSHORE (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1 - AEP", faseAtual: fase, relatedCopsoqCardIds: ["111"] });
  return analisarGrupo({
    rows: [filho],
    pesquisaItems: [makePesquisa({ id: "111", parentIds: ["pai", "filho"] })],
    cards: {
      pai: card("pai", { criadoEm: "2026-10-01T12:00:00Z", campos: { email_do_solicitante: campo(emailPai) } }),
      filho: card("filho", {
        faseAtual: fase,
        criadoEm: filhoCriadoEm,
        fases: [{ nome: "Agendamento de Visita Externa", entrada: "2026-10-02T12:00:00Z", ultimaEntrada: null, saida: null }],
        campos: { objetivo_da_an_lise: campo("Avaliação Ergonômica Preliminar – AEP") },
      }),
    },
    avaliacoes: avaliacao ? new Map([["111", { status: "em_andamento", criadaEm: "2026-10-05T12:00:00Z", quorumEm: null }]]) : new Map(),
    emailsDeTeste: REGRAS_PADRAO.emailsDeTeste,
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

  it("filho criado antes do pai é erro de relação", () => {
    expect(codigos(grupo({ filhoCriadoEm: "2026-06-16T19:24:58Z" }))).toContain("filho_antes_do_pai");
  });

  it("solicitante de teste: só o achado de teste, e a unidade some do painel", () => {
    const analise = grupo({ emailPai: "breno.rios@grupobrmed.com.br" });
    expect(codigos(analise)).toEqual(["solicitante_de_teste"]);
    expect(analise.unidades[0].teste).toBe(true);
  });
});

describe("buildClientePainel com solicitante de teste", () => {
  it("não mostra a unidade de teste ao cliente", () => {
    const filho = makeRow({ id: "filho", empresa: "X (ACME)", grupoEmpresa: "ACME", rootCardId: "pai", etiqueta: "NR1 - AEP" });
    const painel = buildClientePainel({
      rows: [filho],
      pesquisaItems: [],
      cards: { pai: card("pai", { campos: { email_do_solicitante: campo("leonardo.lopes@grupobrmed.com.br") } }) },
      emailsDeTeste: REGRAS_PADRAO.emailsDeTeste,
      grupo: "ACME",
      atualizadoEm: null,
      agora,
    });
    expect(painel.unidades).toHaveLength(0);
  });
});

describe("saudeDosDados", () => {
  it("snapshot mais velho que o alerta é erro; sem lastTimeIn e filled_at, pendências", () => {
    const achados = saudeDosDados({ atualizadoEm: "2026-12-02T04:26:00Z", analises: [grupo()] }, REGRAS_PADRAO, agora);
    expect(achados.map((achado) => achado.codigo)).toEqual(["snapshot_atrasado", "sem_last_time_in", "sem_filled_at"]);
  });
});

describe("demandasSemGrupo", () => {
  it("demanda sem empresa do BR NET é erro, com o card pai para corrigir; de solicitante de teste, é teste", () => {
    const [erro, teste] = demandasSemGrupo(
      [
        { pai: "123", temEmpresa: false, solicitante: "cliente@acme.com" },
        { pai: "456", temEmpresa: false, solicitante: "breno.rios@grupobrmed.com.br" },
      ],
      REGRAS_PADRAO,
    );
    expect(erro).toMatchObject({ gravidade: "erro", codigo: "pai_sem_grupo", card: "123" });
    expect(teste).toMatchObject({ gravidade: "teste", codigo: "solicitante_de_teste", card: "456" });
  });
});
