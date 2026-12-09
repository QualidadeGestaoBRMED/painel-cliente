import type { AepFatos } from "@/src/modulos/painel/dominio/aep-fatos";
import type {
  ClienteAtividade,
  ClienteEntrega,
  ClienteEtapaStatus,
  ClienteEvento,
  ClienteJornada,
  ClienteJornadaEtapa,
  ClienteQuorum,
  ClienteSituacao,
} from "@/src/modulos/painel/tipos";

const diaMes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

export function formatDiaMes(iso: string | null | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : diaMes.format(date);
}

// Etapas da AEP na ótica do cliente: solicitação, visita (se houver), questionário, elaboração e
// entrega. Não há etapa de apresentação: depois da elaboração vem a AEP entregue.
function etapasDaJornada(fatos: AepFatos): ClienteJornadaEtapa[] {
  const { visita, questionario, elaboracao, entrega } = fatos;
  const etapa = (
    id: ClienteJornadaEtapa["id"],
    label: string,
    responsavel: ClienteJornadaEtapa["responsavel"],
    status: ClienteEtapaStatus,
    inicio: string | null,
    fim: string | null,
  ): ClienteJornadaEtapa => ({ id, label, responsavel, status, inicio, fim });

  const etapas = [etapa("solicitacao", "Solicitação recebida", "brmed", "concluida", fatos.solicitadaEm, fatos.solicitadaEm)];
  if (visita.estado !== "sem_visita") {
    const feita = visita.estado === "feita";
    etapas.push(etapa("visita", "Visita técnica", "cliente", feita ? "concluida" : "atual", feita ? visita.data : null, feita ? visita.data : null));
  }
  const questionarioStatus: ClienteEtapaStatus =
    questionario.estado === "concluido" ? "concluida" : questionario.estado === "em_coleta" ? "atual" : "pendente";
  etapas.push(etapa("questionario", "Questionário da sua equipe", "cliente", questionarioStatus, questionario.enviadoEm, questionario.concluidoEm));
  const elaboracaoStatus: ClienteEtapaStatus =
    elaboracao.estado === "concluida" ? "concluida" : elaboracao.estado === "em_andamento" ? "atual" : "pendente";
  etapas.push(etapa("elaboracao", "Elaboração da AEP", "brmed", elaboracaoStatus, elaboracao.inicio, elaboracao.fim));
  etapas.push(etapa("entrega", "AEP entregue", "brmed", entrega.entregue ? "concluida" : "pendente", entrega.em, entrega.em));
  return etapas;
}

// O que depende do cliente agora: agendar a visita em aberto e engajar a equipe enquanto a coleta não
// bate o quórum. Os dois podem estar pendentes juntos.
function atividadesDoCliente(fatos: AepFatos, quorum: ClienteQuorum | null, desdeDaVisita: string | null): ClienteAtividade[] {
  const atividades: ClienteAtividade[] = [];
  if (fatos.questionario.estado === "em_coleta" && !quorum?.atingido && !fatos.questionario.quorumEm) {
    atividades.push({
      tipo: "questionario",
      etiqueta: "Engajar participantes",
      titulo: "Engajar os participantes a responder o questionário",
      desde: fatos.questionario.enviadoEm,
    });
  }
  if (fatos.visita.estado === "em_aberto") {
    atividades.push({ tipo: "visita", etiqueta: "Agendar visita técnica", titulo: "Agendar a visita técnica", desde: desdeDaVisita });
  }
  return atividades;
}

function iniciada(fatos: AepFatos) {
  return (
    fatos.visita.estado !== "sem_visita" ||
    fatos.questionario.estado === "em_coleta" ||
    fatos.questionario.estado === "concluido" ||
    fatos.elaboracao.estado !== "aguardando"
  );
}

const ENTREGA_AGUARDANDO: Record<ClienteAtividade["tipo"], string> = {
  questionario: "Aguardando quórum mínimo",
  visita: "Aguardando a visita técnica",
};

// Sem previsão de data: o prazo de entrega não vai para o cliente por enquanto.
function entregaDaJornada(fatos: AepFatos, situacao: ClienteSituacao, atividade: ClienteAtividade | null): ClienteEntrega {
  if (situacao === "concluida") return { tipo: "entregue", label: "Entregue", data: fatos.entrega.em };
  if (situacao === "nao_iniciada") return { tipo: "nao_iniciada", label: "Não iniciada", data: null };
  if (atividade) return { tipo: "aguardando", label: ENTREGA_AGUARDANDO[atividade.tipo], data: null };
  return { tipo: "em_elaboracao", label: "Em elaboração", data: null };
}

// O que a BR MED está fazendo agora, quando nada depende do cliente.
function acaoDaBrmed(fatos: AepFatos) {
  const { visita, questionario, elaboracao } = fatos;
  if (elaboracao.estado === "concluida") return "AEP pronta · finalizando a entrega";
  if (elaboracao.estado === "em_andamento") return "Elaborando sua AEP";
  if (visita.estado === "prevista") return `Visita técnica marcada para ${formatDiaMes(visita.data)}`;
  if (questionario.estado === "em_coleta") return "Quórum atingido · encerrando a coleta";
  if (questionario.estado !== "concluido") return "Preparando o questionário";
  if (questionario.estado === "concluido") return "Analisando as respostas do questionário";
  return "Planejando sua avaliação";
}

const ACAO_DO_CLIENTE: Record<ClienteAtividade["tipo"], string> = {
  questionario: "Sua equipe está respondendo o questionário",
  visita: "Agendamento da visita técnica",
};

export function jornadaDaUnidade({
  fatos,
  quorum,
  desdeDaVisita = null,
}: {
  fatos: AepFatos;
  quorum: ClienteQuorum | null;
  // Desde quando a visita está em aberto (entrada do card no agendamento), para "há N dias".
  desdeDaVisita?: string | null;
}): ClienteJornada {
  const atividades = fatos.entrega.entregue ? [] : atividadesDoCliente(fatos, quorum, desdeDaVisita);
  const atividade = atividades[0] ?? null;
  const situacao: ClienteSituacao = fatos.entrega.entregue
    ? "concluida"
    : !iniciada(fatos)
      ? "nao_iniciada"
      : atividade
        ? "aguardando_cliente"
        : "com_brmed";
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
            : acaoDaBrmed(fatos),
    entrega: entregaDaJornada(fatos, situacao, atividade),
    etapas: etapasDaJornada(fatos),
    visitaEm: fatos.visita.data,
    visitaEscolhidaEm: fatos.visita.escolhidaEm,
    quorumEm: fatos.questionario.quorumEm,
  };
}

// Linha do tempo detalhada ("Com quem está cada etapa"). O que tem data vem do Pipefy ou da API do
// COPSOQ; o que acontece mas ainda não é gravado aparece sem data, como `sem_registro`, com a lacuna
// correspondente (docs/lacunas-do-snapshot.md). O que ainda falta é dito como o que falta ("Escolher a
// data da visita"), nunca no passado, para não parecer feito.
export function eventosDaJornada(jornada: ClienteJornada, agora = Date.now(), quorum: ClienteQuorum | null = null): ClienteEvento[] {
  const etapa = (id: ClienteJornadaEtapa["id"]) => jornada.etapas.find((item) => item.id === id) ?? null;
  const solicitacao = etapa("solicitacao");
  const visita = etapa("visita");
  const questionario = etapa("questionario");
  const elaboracao = etapa("elaboracao");
  const entrega = etapa("entrega");
  const pendente = (tipo: ClienteAtividade["tipo"]) => jornada.atividades.some((item) => item.tipo === tipo);
  const aguardandoDesde = (tipo: ClienteAtividade["tipo"]) => {
    const desde = formatDiaMes(jornada.atividades.find((item) => item.tipo === tipo)?.desde);
    return desde ? `aguardando você desde ${desde}` : "aguardando você";
  };
  const passou = (iso: string | null) => Boolean(iso && new Date(iso).getTime() <= agora);
  const eventos: ClienteEvento[] = [];
  const evento = (item: Omit<ClienteEvento, "detalhe" | "lacuna"> & Partial<Pick<ClienteEvento, "detalhe" | "lacuna">>) =>
    eventos.push({ detalhe: null, lacuna: null, ...item });
  const registro = (data: string | null | undefined, fonte: ClienteEvento["fonte"], lacuna: string) =>
    data ? { data, fonte, lacuna: null } : { data: null, fonte: "sem_registro" as const, lacuna };

  evento({ id: "solicitacao", titulo: "Solicitação recebida", responsavel: "brmed", estado: "feito", data: solicitacao?.inicio ?? null, fonte: "pipefy" });

  if (visita) {
    const escolhida = Boolean(jornada.visitaEm);
    const agoraNaVisita = !escolhida && pendente("visita");
    evento({
      id: "visita-escolha",
      titulo: escolhida ? "Você escolheu a data da visita" : "Escolher a data da visita",
      responsavel: "cliente",
      estado: escolhida ? "feito" : agoraNaVisita ? "agora" : "pendente",
      detalhe: escolhida ? `visita em ${formatDiaMes(jornada.visitaEm)}` : agoraNaVisita ? aguardandoDesde("visita") : null,
      ...(escolhida ? registro(jornada.visitaEscolhidaEm, "pipefy", "L2") : { data: null, fonte: "pipefy" as const }),
    });
  }

  if (questionario) {
    const enviado = questionario.status !== "pendente";
    evento({
      id: "questionario-disparo",
      titulo: "Questionário enviado à sua equipe",
      responsavel: "brmed",
      estado: enviado ? "feito" : "pendente",
      ...(enviado ? registro(questionario.inicio, "copsoq", "L10") : { data: null, fonte: "copsoq" as const }),
    });
    // Reenvio é da BR MED (pelo COPSOQ) e só entra quando houve: sem ele, a data do último envio é a
    // do próprio disparo. A API não guarda as rodadas, então fica a contagem e a data do mais recente.
    const reenvios = jornada.reenvios ?? 0;
    if (enviado && reenvios > 0) {
      evento({
        id: "questionario-reenvios",
        titulo: "Questionário reenviado à sua equipe",
        responsavel: "brmed",
        estado: "feito",
        data: jornada.ultimoEnvioEm ?? null,
        detalhe: reenvios === 1 ? "1 reenvio" : jornada.ultimoEnvioEm ? `último de ${reenvios} reenvios` : `${reenvios} reenvios`,
        fonte: "copsoq",
      });
    }
  }

  if (visita) {
    const feita = visita.status === "concluida";
    evento({
      id: "visita-realizada",
      titulo: feita ? "Visita técnica realizada" : "Visita técnica",
      responsavel: "brmed",
      estado: feita || passou(jornada.visitaEm) ? "feito" : jornada.visitaEm ? "agora" : "pendente",
      data: jornada.visitaEm,
      detalhe: !feita && jornada.visitaEm ? "prevista" : null,
      fonte: "pipefy",
    });
  }

  if (questionario) {
    const atingido = Boolean(jornada.quorumEm);
    const agoraNoQuorum = !atingido && pendente("questionario");
    const faltam = quorum ? Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas) : null;
    evento({
      id: "quorum",
      titulo: atingido ? "Quórum atingido" : "Atingir o quórum mínimo de respostas",
      responsavel: "cliente",
      estado: atingido ? "feito" : agoraNoQuorum ? "agora" : "pendente",
      data: jornada.quorumEm,
      detalhe:
        atingido && questionario.inicio
          ? `em ${Math.max(1, Math.round((new Date(jornada.quorumEm as string).getTime() - new Date(questionario.inicio).getTime()) / 86_400_000))} dias`
          : agoraNoQuorum && quorum && faltam
            ? `${quorum.respostasConsideradas} de ${quorum.respostasNecessarias} respostas · ${faltam === 1 ? "falta 1" : `faltam ${faltam}`}`
            : agoraNoQuorum
              ? aguardandoDesde("questionario")
              : null,
      fonte: "copsoq",
    });
  }

  if (elaboracao) {
    evento({
      id: "elaboracao-inicio",
      titulo: "Elaboração da AEP iniciada",
      responsavel: "brmed",
      estado: elaboracao.status !== "pendente" ? "feito" : "pendente",
      data: elaboracao.status !== "pendente" ? elaboracao.inicio : null,
      fonte: "calculado",
    });
    evento({
      id: "elaboracao-fim",
      titulo: "Elaboração da AEP concluída",
      responsavel: "brmed",
      estado: elaboracao.status === "concluida" ? "feito" : elaboracao.status === "atual" ? "agora" : "pendente",
      data: elaboracao.status === "concluida" ? elaboracao.fim : null,
      detalhe: null,
      fonte: "pipefy",
    });
  }

  evento({
    id: "entrega",
    titulo: "AEP apresentada e entregue",
    responsavel: "brmed",
    estado: entrega?.status === "concluida" ? "feito" : "pendente",
    data: entrega?.status === "concluida" ? entrega.fim : null,
    fonte: "pipefy",
  });

  return emOrdemCronologica(eventos);
}

// O que já aconteceu, na ordem em que aconteceu. Item feito sem data fica logo depois do item anterior
// no fluxo; o que está em andamento ou ainda vai acontecer vem por último, na ordem do fluxo.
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
