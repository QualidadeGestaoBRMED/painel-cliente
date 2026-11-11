import type {
  ClienteAtividade,
  ClienteEntrega,
  ClienteEtapa,
  ClienteEvento,
  ClienteJornada,
  ClienteJornadaEtapa,
  ClientePesquisa,
  ClienteServico,
  ClienteSituacao,
  ClienteUnidadeStatus,
  ClienteVisita,
} from "@/src/types/cliente";

// Datas que a jornada precisa e que só existem nas linhas do snapshot (não nas etapas).
export type JornadaDatas = {
  entregaPrevista: string | null;
  visitaEm: string | null;
  apresentacaoEm: string | null;
};

const diaMes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

export function formatDiaMes(iso: string | null | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : diaMes.format(date);
}

// AEP é o produto do painel: quando a unidade tem mais de um serviço, ela conduz a jornada.
function servicoPrincipal(servicos: ClienteServico[]) {
  return servicos.find((servico) => servico.tipo === "AEP") ?? servicos[0] ?? null;
}

function etapaPorId(servico: ClienteServico | null, ...ids: string[]) {
  return servico?.etapas.find((etapa) => ids.includes(etapa.id)) ?? null;
}

function jornadaEtapa(
  id: ClienteJornadaEtapa["id"],
  label: string,
  responsavel: ClienteJornadaEtapa["responsavel"],
  etapa: Pick<ClienteEtapa, "status" | "inicio" | "fim">,
): ClienteJornadaEtapa {
  return { id, label, responsavel, status: etapa.status, inicio: etapa.inicio, fim: etapa.fim };
}

// Etapas na linha do tempo do cliente, cada uma com quem está com ela. Etapas que o
// serviço não tem (ex.: AEP sem visita) não aparecem.
function etapasDaJornada(servico: ClienteServico | null, pesquisa: ClientePesquisa | null): ClienteJornadaEtapa[] {
  const etapas: ClienteJornadaEtapa[] = [];
  const triagem = etapaPorId(servico, "triagem");
  const visita = etapaPorId(servico, "visita");
  const coleta = pesquisa?.etapas.find((etapa) => etapa.id === "em-pesquisa") ?? null;
  const elaboracao = etapaPorId(servico, "laudo");
  const apresentacao = etapaPorId(servico, "aprovacao", "apresentacao");

  if (triagem) etapas.push(jornadaEtapa("solicitacao", "Solicitação recebida", "brmed", triagem));
  if (visita) etapas.push(jornadaEtapa("visita", "Visita técnica", "cliente", visita));
  if (coleta) etapas.push(jornadaEtapa("questionario", "Questionário da sua equipe", "cliente", coleta));
  if (elaboracao) etapas.push(jornadaEtapa("elaboracao", "Elaboração da AEP", "brmed", elaboracao));
  if (apresentacao) etapas.push(jornadaEtapa("apresentacao", "Apresentação", "cliente", apresentacao));
  return etapas;
}

// Atividades do cliente em aberto, na ordem de precedência. Visita e questionário correm em
// paralelo: as duas podem estar pendentes ao mesmo tempo, e uma frente da BR MED em paralelo
// (ex.: relatório da visita) não esconde o que depende do cliente.
function atividadesDoCliente(
  servico: ClienteServico | null,
  pesquisa: ClientePesquisa | null,
  datas: JornadaDatas,
): ClienteAtividade[] {
  const atividades: ClienteAtividade[] = [];
  if (pesquisa?.coletaAberta && !pesquisa.quorum?.atingido) {
    atividades.push({
      tipo: "questionario",
      etiqueta: "Engajar participantes",
      titulo: "Engajar os participantes a responder o questionário",
      desde: pesquisa.inicioColeta,
    });
  }
  const visita = etapaPorId(servico, "visita");
  if (visita?.status === "atual" && !datas.visitaEm) {
    atividades.push({
      tipo: "visita",
      etiqueta: "Agendar visita técnica",
      titulo: "Agendar a visita técnica",
      desde: visita.inicio,
    });
  }
  const apresentacao = etapaPorId(servico, "aprovacao", "apresentacao");
  if (apresentacao?.status === "atual" && !datas.apresentacaoEm) {
    atividades.push({
      tipo: "apresentacao",
      etiqueta: "Agendar apresentação",
      titulo: "Agendar a apresentação da AEP",
      desde: apresentacao.inicio,
    });
  }
  return atividades;
}

const ENTREGA_AGUARDANDO: Record<ClienteAtividade["tipo"], string> = {
  questionario: "Aguardando quórum mínimo",
  visita: "Aguardando disponibilidade para visita técnica",
  apresentacao: "Aguardando disponibilidade para apresentação",
};

// "Previsto para" só vale para a entrega da AEP e só enquanto a avaliação está com a BR MED.
function entregaDaJornada(
  situacao: ClienteSituacao,
  atividade: ClienteAtividade | null,
  datas: JornadaDatas,
  entregueEm: string | null,
  agora: number,
): ClienteEntrega {
  if (situacao === "concluida") return { tipo: "entregue", label: "Entregue", data: entregueEm };
  if (situacao === "nao_iniciada") return { tipo: "nao_iniciada", label: "Não iniciada", data: null };
  if (atividade) return { tipo: "aguardando", label: ENTREGA_AGUARDANDO[atividade.tipo], data: null };
  const prevista = formatDiaMes(datas.entregaPrevista);
  if (!prevista) return { tipo: "em_definicao", label: "Em definição", data: null };
  // Previsão que já passou não vai para o cliente: até a BR MED revisar o prazo, ele vê que vem nova data.
  const venceuEm = new Date(datas.entregaPrevista as string).getTime() + 86_400_000;
  if (venceuEm < agora) return { tipo: "em_definicao", label: "Nova previsão em breve", data: null };
  return { tipo: "prevista", label: `Previsto para ${prevista}`, data: datas.entregaPrevista };
}

const ACAO_DO_CLIENTE: Record<ClienteAtividade["tipo"], string> = {
  questionario: "Sua equipe está respondendo o questionário",
  visita: "Escolha da data da visita técnica",
  apresentacao: "Escolha da data da apresentação",
};

// O que a BR MED está fazendo agora, a partir da etapa em andamento do serviço.
function acaoDaBrmed(servico: ClienteServico | null, pesquisa: ClientePesquisa | null, datas: JornadaDatas) {
  const atual = servico?.etapas.find((etapa) => etapa.status === "atual");
  const visitaEm = formatDiaMes(datas.visitaEm);
  const apresentacaoEm = formatDiaMes(datas.apresentacaoEm);
  switch (atual?.id) {
    case "triagem":
      return "Planejando sua avaliação";
    case "visita":
      return visitaEm ? `Visita técnica marcada para ${visitaEm}` : "Organizando a visita técnica";
    case "pesquisa":
      return pesquisa?.coletaAberta ? "Quórum atingido · encerrando a coleta" : "Analisando as respostas do questionário";
    case "laudo":
      return "Elaborando sua AEP";
    case "aprovacao":
    case "apresentacao":
      return apresentacaoEm ? `Apresentação marcada para ${apresentacaoEm}` : "Preparando a apresentação";
    default:
      return "Em andamento com a BR MED";
  }
}

export function jornadaDaUnidade({
  servicos,
  status,
  datas,
  agora = Date.now(),
}: {
  servicos: ClienteServico[];
  status: ClienteUnidadeStatus;
  datas: JornadaDatas;
  agora?: number;
}): ClienteJornada {
  const servico = servicoPrincipal(servicos);
  const pesquisa = servico?.pesquisa ?? null;
  const atividades = status === "em_andamento" ? atividadesDoCliente(servico, pesquisa, datas) : [];
  const atividade = atividades[0] ?? null;
  const situacao: ClienteSituacao =
    status === "concluida"
      ? "concluida"
      : status === "a_iniciar"
        ? "nao_iniciada"
        : atividade
          ? "aguardando_cliente"
          : "com_brmed";
  const etapas = etapasDaJornada(servico, pesquisa);
  const coleta = etapas.find((etapa) => etapa.id === "questionario");
  const ultima = etapas[etapas.length - 1];

  return {
    situacao,
    atividade,
    atividades,
    acao:
      situacao === "concluida"
        ? "AEP entregue"
        : situacao === "nao_iniciada"
          ? "Aguardando início"
          : atividade
            ? ACAO_DO_CLIENTE[atividade.tipo]
            : acaoDaBrmed(servico, pesquisa, datas),
    entrega: entregaDaJornada(situacao, atividade, datas, datas.apresentacaoEm ?? ultima?.fim ?? null, agora),
    etapas,
    visitaEm: datas.visitaEm,
    apresentacaoEm: datas.apresentacaoEm,
    // O quórum fecha a coleta: com ele atingido, o fim da coleta marca o tempo que levou.
    quorumEm: coleta?.status === "concluida" || pesquisa?.quorum?.atingido ? (coleta?.fim ?? null) : null,
  };
}

// Linha do tempo detalhada: cada ida e volta entre BR MED e cliente. O que já tem data vem do
// Pipefy ou da API COPSOQ; o que acontece mas não é gravado em lugar nenhum aparece como
// `sem_registro`, com a lacuna correspondente (docs/painel-cliente-lacunas-de-dados.md).
// Datas sugeridas que venceram sem o cliente escolher: o vencimento (dele) e a vez da BR MED
// sugerir outras, logo em seguida.
function eventosDeVencidas(
  evento: (item: Omit<ClienteEvento, "detalhe" | "lacuna"> & Partial<Pick<ClienteEvento, "detalhe" | "lacuna">>) => void,
  tipo: "visita" | "apresentacao",
  vencidas: { em: string; opcoes: string[] },
  numero: string,
) {
  const nome = tipo === "visita" ? "da visita" : "da apresentação";
  evento({
    id: `${tipo}${numero}-vencidas`,
    titulo: `Datas ${nome} venceram sem resposta`,
    responsavel: "cliente",
    estado: "feito",
    data: vencidas.em,
    detalhe: vencidas.opcoes.length ? `sugeridas: ${vencidas.opcoes.map(formatDiaMes).join(", ")}` : null,
    fonte: "calculado",
  });
  evento({
    id: `${tipo}${numero}-novas-datas`,
    titulo: `A BR MED vai sugerir novas datas ${nome}`,
    responsavel: "brmed",
    estado: "agora",
    data: null,
    fonte: "calculado",
  });
}

export function eventosDaJornada(jornada: ClienteJornada, agora = Date.now()): ClienteEvento[] {
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id) ?? null;
  const solicitacao = etapa("solicitacao");
  const visita = etapa("visita");
  const questionario = etapa("questionario");
  const elaboracao = etapa("elaboracao");
  const apresentacao = etapa("apresentacao");
  const pendente = (tipo: ClienteAtividade["tipo"]) => jornada.atividades.some((item) => item.tipo === tipo);
  const passou = (iso: string | null) => Boolean(iso && new Date(iso).getTime() <= agora);
  const eventos: ClienteEvento[] = [];
  const evento = (item: Omit<ClienteEvento, "detalhe" | "lacuna"> & Partial<Pick<ClienteEvento, "detalhe" | "lacuna">>) =>
    eventos.push({ detalhe: null, lacuna: null, ...item });
  // Data gravada (evento da Jornada ou COPSOQ); sem ela, o item fica marcado como sem registro.
  const marcos = jornada.marcos;
  const registro = (data: string | null | undefined, fonte: ClienteEvento["fonte"], lacuna: string) =>
    data ? { data, fonte, lacuna: null } : { data: null, fonte: "sem_registro" as const, lacuna };

  evento({ id: "solicitacao", titulo: "Solicitação recebida", responsavel: "brmed", estado: "feito", data: solicitacao?.inicio ?? null, fonte: "pipefy" });
  const iniciada = jornada.situacao !== "nao_iniciada";
  evento({ id: "inicio-programado", titulo: "Início programado", responsavel: "brmed", estado: iniciada ? "feito" : "pendente", ...registro(jornada.inicioPrevistoEm, "jornada", "L14") });

  // Com a lista de visitas da Jornada, cada visita tem a própria sequência; a primeira fica aqui e as
  // pedidas depois pela segurança entram entre a elaboração e a apresentação.
  const visitas = jornada.visitas?.length ? jornada.visitas : null;
  const sequenciaDaVisita = (item: ClienteVisita, numero: string) => {
    const sufixo = visitas && visitas.length > 1 ? ` ${item.numero}` : "";
    const id = (nome: string) => `visita${numero}-${nome}`;
    evento({
      id: id("datas"),
      titulo: `Datas da visita${sufixo} enviadas a você`,
      responsavel: "brmed",
      estado: item.status !== "a_agendar" || item.vencidas || item.datasEnviadasEm ? "feito" : "pendente",
      ...registro(item.datasEnviadasEm, "jornada", "L1"),
    });
    if (item.status === "a_agendar" && item.vencidas) eventosDeVencidas(evento, "visita", item.vencidas, numero);
    evento({
      id: id("escolha"),
      titulo: `Você escolheu a data da visita${sufixo}`,
      responsavel: "cliente",
      estado: item.data || item.status === "realizada" ? "feito" : item.status === "aguardando_cliente" ? "agora" : "pendente",
      detalhe: item.data ? `visita em ${formatDiaMes(item.data)}` : null,
      ...registro(item.escolhidaEm, "jornada", "L2"),
    });
  };
  const visitaRealizada = (item: ClienteVisita, numero: string) => {
    const sufixo = visitas && visitas.length > 1 ? ` ${item.numero}` : "";
    const realizada = item.status === "realizada";
    evento({
      id: `visita${numero}-realizada`,
      titulo: realizada ? `Visita técnica${sufixo} realizada` : `Visita técnica${sufixo}`,
      responsavel: "brmed",
      estado: realizada || passou(item.data) ? "feito" : item.data ? "agora" : "pendente",
      data: item.data ?? item.realizadaEm ?? null,
      detalhe: !realizada && item.data ? "marcada" : null,
      fonte: "jornada",
    });
  };
  const numeroDe = (item: ClienteVisita) => (item.numero > 1 ? `-${item.numero}` : "");

  if (visita && visitas) {
    sequenciaDaVisita(visitas[0], "");
  } else if (visita) {
    const iniciada = visita.status !== "pendente";
    evento({
      id: "visita-datas",
      titulo: "Datas da visita enviadas a você",
      responsavel: "brmed",
      estado: iniciada ? "feito" : "pendente",
      ...registro(marcos?.visitaDatasEnviadasEm, "jornada", "L1"),
    });
    // Datas que venceram sem resposta: fica registrado, e a vez volta para a BR MED.
    const vencidas = (jornada.visitas ?? []).find((item) => item.status === "a_agendar" && item.vencidas)?.vencidas ?? null;
    if (vencidas) eventosDeVencidas(evento, "visita", vencidas, "");
    const escolhida = Boolean(jornada.visitaEm) || visita.status === "concluida";
    evento({
      id: "visita-escolha",
      titulo: "Você escolheu a data da visita",
      responsavel: "cliente",
      estado: escolhida ? "feito" : pendente("visita") && !vencidas ? "agora" : "pendente",
      detalhe: jornada.visitaEm ? `visita em ${formatDiaMes(jornada.visitaEm)}` : null,
      ...registro(marcos?.visitaEscolhidaEm, "jornada", "L2"),
    });
  }

  if (questionario) {
    if (jornada.questionarioPrevistoEm) {
      evento({
        id: "questionario-programado",
        titulo: "Questionário programado",
        responsavel: "brmed",
        estado: "feito",
        data: null,
        detalhe: `envio em ${formatDiaMes(jornada.questionarioPrevistoEm)}`,
        fonte: "calculado",
        lacuna: null,
      });
    }
    evento({
      id: "questionario-disparo",
      titulo: "Questionário enviado à sua equipe",
      responsavel: "brmed",
      estado: questionario.inicio ? "feito" : "pendente",
      data: questionario.inicio,
      fonte: "copsoq",
    });
    if (questionario.status !== "pendente") {
      evento({
        id: "questionario-lembretes",
        titulo: "Lembretes e reenvios aos colaboradores",
        responsavel: "cliente",
        estado: questionario.status === "atual" ? "agora" : "feito",
        detalhe: marcos?.ultimoEnvioEm ? "último envio" : null,
        ...registro(marcos?.ultimoEnvioEm, "copsoq", "L4"),
      });
    }
  }

  if (visita && visitas) {
    visitaRealizada(visitas[0], "");
  } else if (visita) {
    const realizada = visita.status === "concluida";
    evento({
      id: "visita-realizada",
      titulo: realizada ? "Visita técnica realizada" : "Visita técnica",
      responsavel: "brmed",
      estado: realizada || passou(jornada.visitaEm) ? "feito" : jornada.visitaEm ? "agora" : "pendente",
      data: realizada ? (jornada.visitaEm ?? visita.fim) : jornada.visitaEm,
      detalhe: !realizada && jornada.visitaEm ? "marcada" : null,
      fonte: "pipefy",
    });
  }

  if (questionario) {
    evento({
      id: "quorum",
      titulo: jornada.quorumEm ? "Quórum atingido" : "Quórum mínimo",
      responsavel: "cliente",
      estado: jornada.quorumEm ? "feito" : pendente("questionario") ? "agora" : "pendente",
      data: jornada.quorumEm,
      detalhe:
        jornada.quorumEm && questionario.inicio
          ? `em ${Math.max(1, Math.round((new Date(jornada.quorumEm).getTime() - new Date(questionario.inicio).getTime()) / 86_400_000))} dias`
          : null,
      fonte: "copsoq",
    });
  }

  if (elaboracao) {
    evento({ id: "elaboracao-inicio", titulo: "Elaboração da AEP iniciada", responsavel: "brmed", estado: elaboracao.inicio ? "feito" : "pendente", data: elaboracao.inicio, fonte: "pipefy" });
    evento({
      id: "elaboracao-fim",
      titulo: "Elaboração da AEP concluída",
      responsavel: "brmed",
      estado: elaboracao.status === "concluida" ? "feito" : elaboracao.status === "atual" ? "agora" : "pendente",
      data: elaboracao.status === "concluida" ? elaboracao.fim : null,
      detalhe: elaboracao.status === "atual" && jornada.entrega.tipo === "prevista" ? `entrega prevista ${formatDiaMes(jornada.entrega.data)}` : null,
      fonte: "pipefy",
    });
  }

  for (const item of visitas?.slice(1) ?? []) {
    sequenciaDaVisita(item, numeroDe(item));
    visitaRealizada(item, numeroDe(item));
  }

  const semApresentacao = Boolean(jornada.semApresentacaoEm);
  const apresentacaoIniciada = Boolean(apresentacao && apresentacao.status !== "pendente");
  // Sem apresentação, não há datas para o cliente: a AEP é entregue quando fica pronta.
  if (!semApresentacao) {
    evento({
      id: "apresentacao-datas",
      titulo: "Datas da apresentação enviadas a você",
      responsavel: "brmed",
      estado: apresentacaoIniciada ? "feito" : "pendente",
      ...registro(jornada.apresentacao?.datasEnviadasEm ?? marcos?.apresentacaoDatasEnviadasEm, "jornada", "L5"),
    });
    const apresentacaoVencida = jornada.apresentacao?.status === "a_agendar" ? (jornada.apresentacao.vencidas ?? null) : null;
    if (apresentacaoVencida) eventosDeVencidas(evento, "apresentacao", apresentacaoVencida, "");
    evento({
      id: "apresentacao-escolha",
      titulo: "Você escolheu a data da apresentação",
      responsavel: "cliente",
      estado: jornada.apresentacaoEm || jornada.situacao === "concluida" ? "feito" : pendente("apresentacao") ? "agora" : "pendente",
      detalhe: jornada.apresentacaoEm ? `apresentação em ${formatDiaMes(jornada.apresentacaoEm)}` : null,
      ...registro(jornada.apresentacao?.escolhidaEm ?? marcos?.apresentacaoEscolhidaEm, "jornada", "L6"),
    });
  }
  evento({
    id: "entrega",
    titulo: semApresentacao ? "AEP entregue" : "AEP apresentada e entregue",
    responsavel: "brmed",
    estado: jornada.situacao === "concluida" ? "feito" : "pendente",
    data: jornada.situacao === "concluida" ? jornada.entrega.data : null,
    fonte: "pipefy",
  });

  return emOrdemCronologica(eventos);
}

// O que já aconteceu, na ordem em que aconteceu: a BR MED pode sugerir datas da visita depois do
// quórum, por exemplo. Item feito sem data fica logo depois do item anterior no fluxo; o que está em
// andamento ou ainda vai acontecer vem por último, na ordem do fluxo.
function emOrdemCronologica(eventos: ClienteEvento[]): ClienteEvento[] {
  let ancora = Number.NEGATIVE_INFINITY;
  return eventos
    .map((evento, posicao) => {
      if (evento.estado !== "feito") return { evento, posicao, quando: Number.POSITIVE_INFINITY };
      if (evento.data) ancora = new Date(evento.data).getTime();
      return { evento, posicao, quando: evento.data ? new Date(evento.data).getTime() : ancora };
    })
    .sort((a, b) => a.quando - b.quando || a.posicao - b.posicao)
    .map((item) => item.evento);
}
