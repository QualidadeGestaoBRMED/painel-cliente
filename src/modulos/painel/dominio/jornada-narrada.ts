import { proximaAcao, type Frase } from "@/src/modulos/painel/dominio/narrativa";
import type { ClienteJornada, ClientePesquisa, ClienteJornadaEtapa, ClienteQuorum, ClienteResponsavel } from "@/src/modulos/painel/tipos";

// A jornada da AEP contada para o informativo: o que cada etapa diz hoje, com quem está e o que vem
// depois. As mesmas etapas de "Onde está sua AEP" no painel (solicitação, visita técnica e questionário
// em paralelo, elaboração, entrega), em texto corrido para imprimir.

const DIA = 86_400_000;
const fmt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null);
const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

export type EtapaDaJornadaNarrada = ClienteJornadaEtapa & { titulo: string; descricao: string; bloqueada: boolean };

function etapa(jornada: ClienteJornada, id: ClienteJornadaEtapa["id"]) {
  return jornada.etapas.find((item) => item.id === id) ?? null;
}

export function emParalelo(jornada: ClienteJornada) {
  return Boolean(etapa(jornada, "visita") && etapa(jornada, "questionario"));
}

function descricao(item: ClienteJornadaEtapa, jornada: ClienteJornada, quorum: ClienteQuorum | null, bloqueada: boolean): string {
  switch (item.id) {
    case "solicitacao":
      return fmt(item.inicio) ? `Recebida pela BR MED em ${fmt(item.inicio)}.` : "Recebida pela BR MED.";
    case "visita":
      if (item.status === "concluida") return fmt(jornada.visitaEm) ? `Realizada em ${fmt(jornada.visitaEm)}.` : "Realizada.";
      if (jornada.visitaEm) return `Marcada para ${fmt(jornada.visitaEm)}.`;
      return "Aguardando você combinar a data com a BR MED.";
    case "questionario": {
      if (item.status === "concluida") {
        return jornada.quorumEm ? `Quórum atingido em ${fmt(jornada.quorumEm)}; coleta encerrada.` : "Coleta encerrada.";
      }
      if (item.status === "atual") {
        if (quorum?.atingido) return "Quórum atingido; a coleta pode ser encerrada.";
        if (quorum) {
          const faltam = Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas);
          return `Sua equipe está respondendo desde ${fmt(item.inicio) ?? "o envio"}: ${quorum.percentual}% do quórum, faltam ${plural(faltam, "resposta", "respostas")}.`;
        }
        return fmt(item.inicio) ? `Sua equipe está respondendo desde ${fmt(item.inicio)}.` : "Sua equipe está respondendo.";
      }
      return "Aguardando o envio do questionário à sua equipe.";
    }
    case "elaboracao":
      if (item.status === "concluida") return fmt(item.fim) ? `Concluída em ${fmt(item.fim)}.` : "Concluída.";
      if (item.status === "atual") return fmt(item.inicio) ? `A BR MED elabora a AEP desde ${fmt(item.inicio)}.` : "A BR MED está elaborando a AEP.";
      if (bloqueada) return emParalelo(jornada) ? "Começa quando a visita e o questionário terminarem." : "Começa quando a etapa anterior terminar.";
      return "A BR MED elabora a AEP com o resultado da visita e do questionário.";
    case "entrega":
      if (item.status === "concluida") return fmt(item.fim) ? `Entregue em ${fmt(item.fim)}.` : "Entregue.";
      return etapa(jornada, "elaboracao")?.status === "concluida" ? "AEP pronta; em entrega." : "Quando a elaboração terminar.";
  }
}

const TITULO: Record<ClienteJornadaEtapa["id"], string> = {
  solicitacao: "Solicitação",
  visita: "Visita técnica",
  questionario: "Questionário da equipe",
  elaboracao: "Elaboração da AEP",
  entrega: "AEP entregue",
};

export function etapasDaJornadaNarradas(jornada: ClienteJornada, quorum: ClienteQuorum | null): EtapaDaJornadaNarrada[] {
  const trilhasAbertas = (["visita", "questionario"] as const).some((id) => {
    const item = etapa(jornada, id);
    return item && item.status !== "concluida";
  });
  return jornada.etapas.map((item) => {
    const bloqueada = item.id === "elaboracao" && item.status === "pendente" && trilhasAbertas;
    return { ...item, titulo: TITULO[item.id], bloqueada, descricao: descricao(item, jornada, quorum, bloqueada) };
  });
}

// Uma linha para abrir a seção: o que acontece agora e o que destrava o próximo passo.
export function proximaViradaDaJornada(jornada: ClienteJornada): string {
  if (jornada.situacao === "concluida") return "A AEP foi entregue. Todas as etapas estão concluídas.";
  if (jornada.situacao === "nao_iniciada") return "A avaliação ainda não começou.";
  const tipos = new Set(jornada.atividades.map((atividade) => atividade.tipo));
  if (tipos.has("visita") && tipos.has("questionario")) {
    return "Dois passos dependem de você: agendar a visita técnica e chegar ao quórum. A elaboração só começa depois dos dois.";
  }
  if (tipos.has("visita")) return "O próximo passo depende de você: agendar a visita técnica.";
  if (tipos.has("questionario")) return "O próximo passo é fechar o quórum do questionário, que depende da participação da sua equipe.";
  return `${jornada.acao}. Nenhuma ação é necessária do seu lado neste momento.`;
}

// Período de uma etapa que já começou: até o fim registrado, até hoje se está em curso. Questionário
// concluído sem fim registrado termina no quórum; sem data nenhuma, o fim fica desconhecido (null) e
// a etapa não conta dias, em vez de esticar até hoje.
export function periodoDaEtapa(
  item: ClienteJornadaEtapa,
  jornada: ClienteJornada,
  agora = Date.now(),
): { inicio: number; fim: number | null } | null {
  if (!item.inicio || item.status === "pendente") return null;
  const inicio = new Date(item.inicio).getTime();
  if (Number.isNaN(inicio)) return null;
  const fimIso = item.fim ?? (item.id === "questionario" && item.status === "concluida" ? jornada.quorumEm : null);
  const fim = fimIso ? new Date(fimIso).getTime() : item.status === "atual" ? agora : null;
  if (fim === null || Number.isNaN(fim) || fim < inicio) return { inicio, fim: null };
  return { inicio, fim };
}

// Dias de cada etapa com você e com a BR MED, contando as etapas que já começaram até o fim ou até hoje.
// Visita e questionário em paralelo somam cada um o seu tempo.
export function tempoPorResponsavel(jornada: ClienteJornada, agora = Date.now()): Record<ClienteResponsavel, number> {
  const total = { brmed: 0, cliente: 0 };
  for (const item of jornada.etapas) {
    const periodo = periodoDaEtapa(item, jornada, agora);
    if (periodo?.fim == null) continue;
    total[item.responsavel] += Math.round((periodo.fim - periodo.inicio) / DIA);
  }
  return total;
}

// Próxima ação do informativo: a visita em aberto vem primeiro (sem ela a elaboração não começa); depois,
// a da pesquisa (engajar a equipe); sem nada com o cliente, o que a BR MED está fazendo.
export function proximaAcaoDaJornada(jornada: ClienteJornada, pesquisa: ClientePesquisa): Frase {
  if (jornada.situacao === "concluida") return { texto: "AEP entregue.", destaque: "Nenhuma ação pendente do seu lado." };
  if (jornada.atividades.some((atividade) => atividade.tipo === "visita")) {
    return {
      texto: "Combine com a BR MED a data da visita técnica.",
      destaque: "A elaboração da AEP só começa depois dela e do questionário.",
    };
  }
  if (pesquisa.coletaAberta) return proximaAcao(pesquisa);
  return { texto: `${jornada.acao}.`, destaque: "Nenhuma ação é necessária do seu lado neste momento." };
}
