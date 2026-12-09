// Leitura do envio do questionário a cada participante, a partir da listagem do COPSOQ:
// recebeu o convite, nunca recebeu nada, e quando foi o último envio da pesquisa.

import type { ParticipanteListItem, ParticipanteNotificacao } from "@/src/fontes/copsoq/tipos";

// O que as leituras de envio precisam saber de uma pessoa. Onde `responded` existe, ele MANDA:
// responder é a única prova direta de que a mensagem chegou, e não depende de a API ter
// registrado o disparo.
type ParticipanteComEnvio = {
  last_notification?: ParticipanteNotificacao[] | null;
  invites_sent?: number | null;
  responded?: boolean;
  // `false` = a API não tem dado suficiente para afirmar "recebeu"/"não recebeu" desta pessoa
  // (avaliação anterior ao rastreio de notificação). Ausente ou `true` = confiável.
  coverage_reliable?: boolean;
};

// Chegou ao destino no que é observável: `DELIVERED` só existe no WhatsApp, e no e-mail `SENT`
// é o teto (o provedor não emite evento de entrega).
const STATUS_RECEBIDO = new Set(["SENT", "DELIVERED"]);

// Ainda em curso: o provedor aceitou e não respondeu. Nem recebido nem falho.
const STATUS_EM_CURSO = new Set(["PENDING"]);

// Ordens que alcançaram a pessoa, já contadas por ela do lado da API. `null` = a API não informou.
function contagemEnvios(item: ParticipanteComEnvio): number | null {
  const total = item.invites_sent;
  return typeof total === "number" && Number.isFinite(total) ? Math.max(0, Math.trunc(total)) : null;
}

// Ausente e vazio são casos diferentes: `null` = a API não informa, `[]` = nunca notificada.
function notificacoesDe(item: ParticipanteComEnvio): ParticipanteNotificacao[] | null {
  return Array.isArray(item.last_notification) ? item.last_notification : null;
}

// Nunca saiu mensagem nenhuma para esta pessoa (diferente de "não recebeu": quem levou um bounce
// recebeu tentativa). `false` também quando não sabemos: a tela não afirma "nunca enviamos" sem dado.
export function nuncaHouveEnvio(item: ParticipanteComEnvio): boolean {
  if (item.responded) return false;
  // O contador é a fonte melhor: a API já descarta a rodada que não produziu mensagem.
  const envios = contagemEnvios(item);
  if (envios !== null) return envios === 0;
  const notificacoes = notificacoesDe(item);
  if (!notificacoes) return false;
  return notificacoes.every((n) => n.status === "NOT_SENT");
}

// Recebeu = alguma mensagem chegou onde é observável, não "alguma ordem saiu". `null` é "não sei"
// e não entra em nenhum dos lados: afirmar "não recebeu" sem dado é inventar.
export function recebeuConvite(item: ParticipanteComEnvio): boolean | null {
  if (item.responded) return true;
  if (item.coverage_reliable === false) return null;
  const notificacoes = notificacoesDe(item);
  if (notificacoes) {
    // Lista vazia é fato: "nunca notificada".
    if (!notificacoes.length) return false;
    if (notificacoes.some((n) => STATUS_RECEBIDO.has(n.status))) return true;
    if (notificacoes.every((n) => STATUS_EM_CURSO.has(n.status))) return null;
    return false;
  }
  // Sem o status por canal, o contador é o que há.
  const total = contagemEnvios(item);
  return total === null ? null : total > 0;
}

// Último envio (ou reenvio) da pesquisa a alguém: a mensagem mais recente entre todos os
// participantes. "NOT_SENT" não saiu; falha conta, porque o envio aconteceu. `null` sem registro.
export function ultimoEnvio(participantes: Pick<ParticipanteListItem, "last_notification">[]): string | null {
  let ultimo: string | null = null;
  for (const participante of participantes) {
    for (const notificacao of participante.last_notification ?? []) {
      const em = notificacao.status_at;
      if (!em || notificacao.status === "NOT_SENT") continue;
      if (!ultimo || new Date(em).getTime() > new Date(ultimo).getTime()) ultimo = em;
    }
  }
  return ultimo;
}

// Quantas vezes o questionário foi reenviado: o maior número de convites que alguém recebeu, menos o
// primeiro envio. A API guarda só a última mensagem de cada pessoa, não o histórico das rodadas; é o
// que dá para afirmar ("reenviado até N vezes"). `null` quando ninguém tem o contador.
export function reenviosDaPesquisa(participantes: Pick<ParticipanteListItem, "invites_sent">[]): number | null {
  let maior: number | null = null;
  for (const participante of participantes) {
    const envios = contagemEnvios(participante);
    if (envios !== null && (maior === null || envios > maior)) maior = envios;
  }
  return maior === null ? null : Math.max(0, maior - 1);
}
