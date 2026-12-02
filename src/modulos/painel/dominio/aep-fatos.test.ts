import { describe, expect, it } from "vitest";

import type { AvaliacaoCopsoq } from "@/src/fontes/copsoq/tipos";
import type { CardDoPipefy } from "@/src/fontes/pipefy/tipos";
import { dataDoPipefy, fatosDaAep, pesquisaConta } from "@/src/modulos/painel/dominio/aep-fatos";

// "Hoje" fixo: 02/12/2026 12:00 (UTC).
const agora = new Date("2026-12-02T12:00:00Z").getTime();

function card(overrides: Partial<Omit<CardDoPipefy, "campos">> & { campos?: Record<string, string> } = {}): CardDoPipefy {
  const { campos = {}, ...resto } = overrides;
  return {
    id: "filho-1",
    faseAtual: "Triagem Técnica (Segurança do Trabalho)",
    criadoEm: "2026-10-01T12:00:00Z",
    fases: [],
    ...resto,
    campos: Object.fromEntries(Object.entries(campos).map(([id, valor]) => [id, { valor, preenchidoEm: null }])),
  };
}

const copsoq = (status: AvaliacaoCopsoq["status"], datas: Partial<AvaliacaoCopsoq> = {}): AvaliacaoCopsoq => ({
  status,
  criadaEm: "2026-10-05T12:00:00Z",
  quorumEm: null,
  ...datas,
});

const fatos = (filho: CardDoPipefy, avaliacao: AvaliacaoCopsoq | null = copsoq("em_andamento"), temPesquisa = true) =>
  fatosDaAep({ filho, tipo: "AEP", solicitadaEm: "2026-10-01T12:00:00Z", temPesquisa, avaliacao, agora });

const fase = (nome: string, entrada: string, ultimaEntrada: string | null = null) => ({ nome, entrada, ultimaEntrada, saida: null });
const ANEXO = "https://app.pipefy.com/storage/v1/signed/uploads/x/arquivo.pdf";

describe("dataDoPipefy", () => {
  it("lê o textual do Pipefy no horário de Brasília", () => {
    expect(dataDoPipefy("31 de Julho de 2026, 09:00")).toBe("2026-07-31T12:00:00.000Z");
    expect(dataDoPipefy("")).toBeNull();
  });
});

describe("visita (campo Informar data inicial da realização da visita)", () => {
  it("sem data e fora do agendamento: não tem visita", () => {
    expect(fatos(card()).visita.estado).toBe("sem_visita");
  });

  it("no agendamento sem data: em aberto", () => {
    expect(fatos(card({ faseAtual: "Agendamento de Visita Externa" })).visita.estado).toBe("em_aberto");
  });

  it("data futura: prevista; data que já passou: feita, em qualquer fase", () => {
    const futura = card({ faseAtual: "Agendamento de Visita Externa", campos: { informar_data_da_realiza_o_da_visita: "10 de Dezembro de 2026, 09:00" } });
    expect(fatos(futura).visita).toMatchObject({ estado: "prevista", data: "2026-12-10T12:00:00.000Z" });
    const passada = card({ faseAtual: "Aguardando Relatórios", campos: { informar_data_da_realiza_o_da_visita: "20 de Novembro de 2026, 09:00" } });
    expect(fatos(passada).visita.estado).toBe("feita");
  });

  it('"Será realizada visita externa?" = Não: sem visita, mesmo com data ou no agendamento', () => {
    const nao = (extra: Record<string, string> = {}, faseAtual?: string) =>
      fatos(card({ ...(faseAtual ? { faseAtual } : {}), campos: { ser_realizada_visita_externa_nr1: "Não", ...extra } })).visita;
    expect(nao()).toMatchObject({ estado: "sem_visita", contradizSemVisita: false });
    expect(nao({}, "Agendamento de Visita Externa")).toMatchObject({ estado: "sem_visita", contradizSemVisita: true });
    expect(nao({ informar_data_da_realiza_o_da_visita: "20 de Novembro de 2026, 09:00" })).toMatchObject({ estado: "sem_visita", data: null, contradizSemVisita: true });
  });

  it('"Sim" sem data: visita a agendar em qualquer fase, mesmo antes do agendamento', () => {
    expect(fatos(card({ campos: { ser_realizada_visita_externa_nr1: "Sim" } })).visita.estado).toBe("em_aberto");
    // Sem resposta, decide a fase.
    expect(fatos(card()).visita.estado).toBe("sem_visita");
  });

  it("data futura com a AEP entregue ou concluída: feita na data marcada, com a data real por confirmar", () => {
    const futura = { informar_data_da_realiza_o_da_visita: "10 de Dezembro de 2026, 09:00" };
    const entregue = card({ campos: futura, fases: [fase("Demanda Finalizada Cliente", "2026-11-30T18:00:00Z")] });
    expect(fatos(entregue, copsoq("finalizado")).visita).toMatchObject({ estado: "feita", data: "2026-12-10T12:00:00.000Z", dataPorConfirmar: true });

    const concluida = card({
      campos: { ...futura, laudo_copsoq_aep: ANEXO, documento_seguran_a_pdf: ANEXO, anexar_relat_rio_elaborado: ANEXO },
      fases: [fase("Enviar Demandas para a Próxima Área (Segurança do Trabalho)", "2026-11-28T15:00:00Z")],
    });
    const fatosConcluida = fatos(concluida, copsoq("em_avaliacao", { quorumEm: "2026-11-10T12:00:00Z" }));
    expect(fatosConcluida.visita).toMatchObject({ estado: "feita", dataPorConfirmar: true });
    // O início da elaboração não usa a data marcada, que está no futuro.
    expect(fatosConcluida.elaboracao).toMatchObject({ estado: "concluida", inicio: "2026-11-10T12:00:00Z" });

    // Ainda em andamento, a data futura continua prevista.
    expect(fatos(card({ campos: futura }), copsoq("finalizado")).visita).toMatchObject({ estado: "prevista", dataPorConfirmar: false });
  });
});

describe("questionário (API do COPSOQ)", () => {
  it("o envio é a criação da avaliação no COPSOQ", () => {
    expect(fatos(card()).questionario).toMatchObject({ estado: "em_coleta", enviadoEm: "2026-10-05T12:00:00Z" });
  });

  it("fora de em_andamento a coleta está encerrada, e o fim é o quórum atingido", () => {
    expect(fatos(card(), copsoq("em_avaliacao", { quorumEm: "2026-11-01T12:00:00Z" })).questionario).toMatchObject({
      estado: "concluido",
      concluidoEm: "2026-11-01T12:00:00Z",
      finalizado: false,
    });
  });

  it("sem pesquisa no card, não foi disparado; com pesquisa e sem avaliação no COPSOQ, é erro", () => {
    expect(fatos(card(), null, false).questionario.estado).toBe("nao_disparado");
    expect(fatos(card(), null, true).questionario.estado).toBe("erro");
  });

  it("arquivada só conta com o laudo anexado no card filho, com ou sem quórum, e aí foi finalizada", () => {
    const comLaudo = card({ campos: { laudo_copsoq_aep: ANEXO } });
    expect(pesquisaConta(copsoq("arquivado"), comLaudo, "AEP")).toBe(true);
    expect(pesquisaConta(copsoq("arquivado", { quorumEm: "2026-11-01T12:00:00Z" }), card(), "AEP")).toBe(false);
    expect(fatos(comLaudo, copsoq("arquivado")).questionario).toMatchObject({ estado: "concluido", finalizado: true });
  });
});

describe("elaboração da AEP", () => {
  const visitaFeita = { informar_data_da_realiza_o_da_visita: "20 de Novembro de 2026, 09:00" };

  it("visita feita mas coleta aberta (Aguardando Relatórios): ainda não está em elaboração", () => {
    const filho = card({ faseAtual: "Aguardando Relatórios", campos: visitaFeita });
    expect(fatos(filho).elaboracao.estado).toBe("aguardando");
  });

  it("coleta fechada e visita passada: em elaboração desde o que terminou por último", () => {
    const filho = card({ faseAtual: "Aguardando Relatórios", campos: visitaFeita });
    const elaboracao = fatos(filho, copsoq("em_avaliacao", { quorumEm: "2026-11-25T12:00:00Z" })).elaboracao;
    expect(elaboracao).toMatchObject({ estado: "em_andamento", inicio: "2026-11-25T12:00:00Z" });
  });

  it("sem visita, basta o questionário fechar", () => {
    expect(fatos(card(), copsoq("finalizado", { quorumEm: "2026-11-10T12:00:00Z" })).elaboracao).toMatchObject({
      estado: "em_andamento",
      inicio: "2026-11-10T12:00:00Z",
    });
  });

  it("feita só com a passagem pela próxima área, o laudo, o documento de segurança e, com visita, o relatório", () => {
    const base = {
      faseAtual: "Demandas Aprovadas (Segurança do Trabalho)",
      fases: [fase("Enviar Demandas para a Próxima Área (Segurança do Trabalho)", "2026-11-28T15:00:00Z")],
    };
    const semRelatorio = card({ ...base, campos: { ...visitaFeita, laudo_copsoq_aep: ANEXO, documento_seguran_a_pdf: ANEXO } });
    expect(fatos(semRelatorio, copsoq("finalizado")).elaboracao).toMatchObject({
      estado: "em_andamento",
      pendencias: ["anexo em Anexar relatório elaborado"],
    });
    const completo = card({ ...base, campos: { ...visitaFeita, laudo_copsoq_aep: ANEXO, documento_seguran_a_pdf: ANEXO, anexar_relat_rio_elaborado: ANEXO } });
    expect(fatos(completo, copsoq("finalizado")).elaboracao).toMatchObject({ estado: "concluida", fim: "2026-11-28T15:00:00Z" });
  });
});

describe("entrega", () => {
  const finalizado = card({ fases: [fase("Demanda Finalizada Cliente", "2026-11-30T18:00:00Z")] });

  it("precisa da fase Demanda Finalizada Cliente e do COPSOQ finalizado", () => {
    expect(fatos(finalizado, copsoq("finalizado")).entrega).toEqual({ entregue: true, em: "2026-11-30T18:00:00Z" });
    expect(fatos(finalizado, copsoq("em_avaliacao")).entrega.entregue).toBe(false);
    expect(fatos(card(), copsoq("finalizado")).entrega.entregue).toBe(false);
  });

  it("se o card voltou à fase, vale a última entrada (lastTimeIn)", () => {
    const voltou = card({ fases: [fase("Demanda Finalizada Cliente", "2026-11-20T18:00:00Z", "2026-11-30T18:00:00Z")] });
    expect(fatos(voltou, copsoq("finalizado")).entrega.em).toBe("2026-11-30T18:00:00Z");
  });
});
