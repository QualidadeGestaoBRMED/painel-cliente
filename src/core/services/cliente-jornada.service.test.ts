import { describe, expect, it } from "vitest";

import { eventosDaJornada, jornadaDaUnidade, type JornadaDatas } from "@/src/core/services/cliente-jornada.service";
import type { ClienteEtapa, ClienteEtapaStatus, ClientePesquisa, ClienteServico } from "@/src/types/cliente";

function etapa(id: string, status: ClienteEtapaStatus, inicio: string | null = null, fim: string | null = null): ClienteEtapa {
  return { id, label: id, status, inicio, fim };
}

function pesquisa(overrides: Partial<ClientePesquisa> = {}): ClientePesquisa {
  return {
    id: "copsoq-1",
    tipo: "AEP",
    status: "atual",
    faseLabel: "Coleta de respostas",
    coletaAberta: true,
    inicioColeta: "2026-10-27T12:00:00.000Z",
    etapas: [etapa("em-pesquisa", "atual", "2026-10-27T12:00:00.000Z")],
    quorum: {
      atingido: false,
      percentual: 74,
      respostasConsideradas: 92,
      respostasNecessarias: 124,
      totalRespostas: 96,
      totalColaboradores: 154,
      ghes: [],
    },
    ...overrides,
  };
}

function aep(etapas: Record<string, ClienteEtapaStatus>, pesquisaAep: ClientePesquisa | null = null): ClienteServico {
  return {
    tipo: "AEP",
    label: "Avaliação Ergonômica Preliminar",
    sigla: "AEP",
    status: "atual",
    etapas: Object.entries(etapas).map(([id, status]) => etapa(id, status, status === "pendente" ? null : "2026-10-01T12:00:00.000Z")),
    pesquisa: pesquisaAep,
  };
}

const semDatas: JornadaDatas = { entregaPrevista: null, visitaEm: null, apresentacaoEm: null };
// "Hoje" fixo nos testes: 05/11/2026.
const agora = new Date("2026-11-05T12:00:00.000Z").getTime();

describe("jornadaDaUnidade", () => {
  it("coloca o questionário com o cliente enquanto o quórum não bate", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "atual", laudo: "pendente", aprovacao: "pendente" }, pesquisa())],
      status: "em_andamento",
      datas: { ...semDatas, entregaPrevista: "2026-11-28T12:00:00.000Z" },
    });
    expect(jornada.situacao).toBe("aguardando_cliente");
    expect(jornada.atividade?.etiqueta).toBe("Engajar participantes");
    // Enquanto depende do cliente, a entrega não tem previsão.
    expect(jornada.entrega).toEqual({ tipo: "aguardando", label: "Aguardando quórum mínimo", data: null });
  });

  it("dá precedência à atividade do cliente mesmo com outra frente da BR MED em andamento", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "atual", laudo: "atual", aprovacao: "pendente" }, pesquisa())],
      status: "em_andamento",
      datas: semDatas,
    });
    expect(jornada.situacao).toBe("aguardando_cliente");
    expect(jornada.acao).toBe("Sua equipe está respondendo o questionário");
  });

  it("mostra a visita pendente mesmo depois do quórum batido", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "atual", pesquisa: "concluida", laudo: "pendente" }, pesquisa({ coletaAberta: false, status: "concluida" }))],
      status: "em_andamento",
      datas: semDatas,
    });
    expect(jornada.situacao).toBe("aguardando_cliente");
    expect(jornada.atividades.map((item) => item.tipo)).toEqual(["visita"]);
  });

  it("lista visita e questionário quando os dois dependem do cliente", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "atual", pesquisa: "atual", laudo: "pendente" }, pesquisa())],
      status: "em_andamento",
      datas: semDatas,
    });
    expect(jornada.atividades.map((item) => item.tipo)).toEqual(["questionario", "visita"]);
    expect(jornada.atividade?.tipo).toBe("questionario");
  });

  it("pede a data da visita só enquanto ela não foi marcada", () => {
    const servicos = [aep({ triagem: "concluida", visita: "atual", pesquisa: "pendente" })];
    const semVisita = jornadaDaUnidade({ servicos, status: "em_andamento", datas: semDatas });
    expect(semVisita.atividade?.tipo).toBe("visita");
    expect(semVisita.entrega.label).toBe("Aguardando disponibilidade para visita técnica");

    const marcada = jornadaDaUnidade({ servicos, status: "em_andamento", datas: { ...semDatas, visitaEm: "2026-11-10T12:00:00.000Z" } });
    expect(marcada.situacao).toBe("com_brmed");
    expect(marcada.acao).toBe("Visita técnica marcada para 10/11");
  });

  it("mostra a previsão de entrega só quando está com a BR MED, sem nota de prazo", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "concluida", laudo: "atual" }, pesquisa({ coletaAberta: false, status: "concluida" }))],
      status: "em_andamento",
      datas: { ...semDatas, entregaPrevista: "2026-11-21T12:00:00.000Z" },
      agora,
    });
    expect(jornada.situacao).toBe("com_brmed");
    expect(jornada.acao).toBe("Elaborando sua AEP");
    expect(jornada.entrega.label).toBe("Previsto para 21/11");
  });

  it("não mostra ao cliente uma previsão que já passou", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", laudo: "atual" })],
      status: "em_andamento",
      datas: { ...semDatas, entregaPrevista: "2026-06-11T12:00:00.000Z" },
      agora,
    });
    expect(jornada.entrega).toEqual({ tipo: "em_definicao", label: "Nova previsão em breve", data: null });
  });

  it("pede a data da apresentação, que é quando a AEP é entregue", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", laudo: "concluida", aprovacao: "atual" })],
      status: "em_andamento",
      datas: { ...semDatas, entregaPrevista: "2026-11-21T12:00:00.000Z" },
    });
    expect(jornada.atividade?.etiqueta).toBe("Agendar apresentação");
    expect(jornada.entrega.label).toBe("Aguardando disponibilidade para apresentação");
  });

  it("não inventa atividade para avaliação não iniciada nem concluída", () => {
    const naoIniciada = jornadaDaUnidade({ servicos: [aep({ triagem: "pendente" })], status: "a_iniciar", datas: semDatas });
    expect(naoIniciada.situacao).toBe("nao_iniciada");
    expect(naoIniciada.entrega.label).toBe("Não iniciada");

    const concluida = jornadaDaUnidade({ servicos: [aep({ triagem: "concluida", aprovacao: "concluida" })], status: "concluida", datas: semDatas });
    expect(concluida.situacao).toBe("concluida");
    expect(concluida.atividade).toBeNull();
    expect(concluida.entrega.label).toBe("Entregue");
  });

  it("monta a linha do tempo com o responsável de cada etapa", () => {
    const jornada = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "atual", laudo: "pendente", aprovacao: "pendente" }, pesquisa())],
      status: "em_andamento",
      datas: semDatas,
    });
    expect(jornada.etapas.map((item) => [item.id, item.responsavel])).toEqual([
      ["solicitacao", "brmed"],
      ["visita", "cliente"],
      ["questionario", "cliente"],
      ["elaboracao", "brmed"],
      ["apresentacao", "cliente"],
    ]);
  });
});

describe("eventosDaJornada", () => {
  it("lista as idas e voltas e marca o que ainda não é registrado", () => {
    const jornada = {
      ...jornadaDaUnidade({
        servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "atual", laudo: "pendente", aprovacao: "pendente" }, pesquisa())],
        status: "em_andamento",
        datas: { ...semDatas, visitaEm: "2026-10-28T12:00:00.000Z" },
        agora,
      }),
      // A data do envio vem da Jornada (aprovada pelo suporte), não da véspera da visita.
      questionarioPrevistoEm: "2026-11-05T12:00:00.000Z",
    };
    const eventos = eventosDaJornada(jornada, agora);
    expect(eventos.map((evento) => evento.id)).toEqual([
      "solicitacao",
      "inicio-programado",
      "visita-datas",
      "visita-escolha",
      "questionario-programado",
      "questionario-disparo",
      "visita-realizada",
      // Em andamento vem depois do que já aconteceu.
      "questionario-lembretes",
      "quorum",
      "elaboracao-inicio",
      "elaboracao-fim",
      "apresentacao-datas",
      "apresentacao-escolha",
      "entrega",
    ]);
    // O que acontece mas não é gravado não ganha data inventada.
    const semRegistro = eventos.filter((evento) => evento.fonte === "sem_registro");
    expect(semRegistro.every((evento) => evento.data === null && evento.lacuna)).toBe(true);
    expect(eventos.find((evento) => evento.id === "quorum")?.estado).toBe("agora");
    expect(eventos.find((evento) => evento.id === "visita-escolha")?.detalhe).toBe("visita em 28/10");
    expect(eventos.find((evento) => evento.id === "questionario-programado")?.detalhe).toBe("envio em 05/11");
  });

  it("usa as datas gravadas na Jornada e no COPSOQ quando existem", () => {
    const jornada = {
      ...jornadaDaUnidade({
        servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "atual", laudo: "pendente", aprovacao: "pendente" }, pesquisa())],
        status: "em_andamento",
        datas: { ...semDatas, visitaEm: "2026-10-28T12:00:00.000Z" },
        agora,
      }),
      inicioPrevistoEm: "2026-10-01",
      marcos: {
        visitaDatasEnviadasEm: "2026-10-20T12:00:00Z",
        visitaEscolhidaEm: "2026-10-22T12:00:00Z",
        apresentacaoDatasEnviadasEm: null,
        apresentacaoEscolhidaEm: null,
        ultimoEnvioEm: "2026-10-30T12:00:00Z",
      },
    };
    const por = (id: string) => eventosDaJornada(jornada, agora).find((evento) => evento.id === id);
    expect(por("inicio-programado")).toMatchObject({ data: "2026-10-01", fonte: "jornada", lacuna: null });
    expect(por("visita-datas")).toMatchObject({ data: "2026-10-20T12:00:00Z", fonte: "jornada" });
    expect(por("visita-escolha")).toMatchObject({ data: "2026-10-22T12:00:00Z", detalhe: "visita em 28/10" });
    expect(por("questionario-lembretes")).toMatchObject({ data: "2026-10-30T12:00:00Z", fonte: "copsoq", detalhe: "último envio" });
    // Sem evento gravado (demanda anterior à Jornada), continua sem data, sem inventar.
    expect(por("apresentacao-datas")).toMatchObject({ data: null, fonte: "sem_registro", lacuna: "L5" });
  });

  it("mostra ao cliente que as datas sugeridas venceram e que a vez é da BR MED", () => {
    const jornada = {
      ...jornadaDaUnidade({
        servicos: [aep({ triagem: "concluida", visita: "atual", pesquisa: "pendente", laudo: "pendente", aprovacao: "pendente" }, pesquisa())],
        status: "em_andamento",
        datas: semDatas,
        agora,
      }),
      visitas: [
        {
          numero: 1,
          status: "a_agendar" as const,
          data: null,
          opcoes: [],
          vencidas: { em: "2026-10-30T11:00:00Z", opcoes: ["2026-11-01T12:00:00Z", "2026-11-02T17:00:00Z"] },
        },
      ],
    };
    const eventos = eventosDaJornada(jornada, agora);
    const ids = eventos.map((evento) => evento.id);
    const ordem = ["visita-datas", "visita-vencidas", "visita-novas-datas", "visita-escolha"].map((id) => ids.indexOf(id));
    expect(ordem.every((posicao, i) => posicao >= 0 && (i === 0 || posicao > ordem[i - 1]))).toBe(true);
    const vencidas = eventos.find((evento) => evento.id === "visita-vencidas");
    expect(vencidas).toMatchObject({ responsavel: "cliente", estado: "feito", data: "2026-10-30T11:00:00Z", detalhe: "sugeridas: 01/11, 02/11" });
    expect(eventos.find((evento) => evento.id === "visita-novas-datas")).toMatchObject({ responsavel: "brmed", estado: "agora" });
    expect(eventos.find((evento) => evento.id === "visita-escolha")?.estado).toBe("pendente");
  });
});

describe("eventosDaJornada em ordem cronológica", () => {
  it("datas da visita sugeridas depois do quórum aparecem depois do quórum, e cada visita tem a sua sequência", () => {
    const base = jornadaDaUnidade({
      servicos: [aep({ triagem: "concluida", visita: "concluida", pesquisa: "concluida", laudo: "atual", aprovacao: "pendente" }, pesquisa())],
      status: "em_andamento",
      datas: semDatas,
      agora,
    });
    const jornada = {
      ...base,
      quorumEm: "2026-10-10T12:00:00Z",
      visitas: [
        {
          numero: 1,
          status: "realizada" as const,
          data: "2026-10-20T12:00:00Z",
          opcoes: [],
          datasEnviadasEm: "2026-10-12T12:00:00Z",
          escolhidaEm: "2026-10-13T12:00:00Z",
        },
        { numero: 2, status: "aguardando_cliente" as const, data: null, opcoes: ["2026-11-20T12:00:00Z"], datasEnviadasEm: "2026-10-25T12:00:00Z" },
      ],
    };
    const ids = eventosDaJornada(jornada, agora).map((evento) => evento.id);
    const antes = (a: string, b: string) => ids.indexOf(a) >= 0 && ids.indexOf(a) < ids.indexOf(b);
    expect(antes("quorum", "visita-datas")).toBe(true);
    expect(antes("visita-datas", "visita-escolha")).toBe(true);
    expect(antes("visita-escolha", "visita-realizada")).toBe(true);
    expect(antes("visita-realizada", "visita-2-datas")).toBe(true);
    // A escolha da visita 2 é a vez do cliente: fica com o que está em andamento, depois do que já aconteceu.
    expect(antes("visita-2-datas", "visita-2-escolha")).toBe(true);
    expect(eventosDaJornada(jornada, agora).find((evento) => evento.id === "visita-2-escolha")).toMatchObject({
      titulo: "Você escolheu a data da visita 2",
      estado: "agora",
    });
  });
});
