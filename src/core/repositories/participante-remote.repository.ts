import "server-only";

import { actorHeader, jornadaConfig } from "@/src/lib/jornada-api";
import { parseParticipanteApiError, type ParticipanteApiError } from "@/src/core/services/participante-form.service";
import type {
  Participante,
  ParticipanteCanal,
  ParticipanteDesativacao,
  ParticipanteHistorico,
  ParticipanteInput,
  ParticipanteListItem,
} from "@/src/types/participante";

// Participantes da campanha, via Jornada (painel-nr01-cliente-back), que repassa ao COPSOQ.
// O front não conhece o COPSOQ nem a chave dele: a Jornada confere se a campanha pertence a
// uma demanda e devolve status e corpo do COPSOQ como vieram.
//
//   GET   /v1/campaigns/{avaliacao_id}/participants
//   POST  /v1/campaigns/{avaliacao_id}/participants
//   GET   /v1/campaigns/{avaliacao_id}/participants/{participante_id}
//   PATCH /v1/campaigns/{avaliacao_id}/participants/{participante_id}
//   POST  /v1/campaigns/{avaliacao_id}/participants/{participante_id}/deactivate
//   GET   /v1/campaigns/{avaliacao_id}/participants/{participante_id}/history
//
// `avaliacao_id` é o id da campanha no COPSOQ (`pesquisa.id` do painel).

export class ParticipanteRemoteError extends Error {
  status: number;
  fieldErrors: ParticipanteApiError["fieldErrors"];

  constructor({ status, message, fieldErrors }: ParticipanteApiError) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type RequestOptions = {
  method: "GET" | "POST" | "PATCH";
  path: string;
  body?: unknown;
  // E-mail do operador logado, para a trilha da API gravar a pessoa em vez da
  // chave (`actor_id: "email:…"` em vez de `api_key:<id>`). Opcional do lado da
  // API: omitir continua funcionando. Vai em toda escrita e nas leituras de dados pessoais
  // (detalhe e histórico), para a Jornada conferir a permissão de participantes.
  operatorEmail?: string | null;
};

async function callParticipanteApi({ method, path, body, operatorEmail }: RequestOptions): Promise<unknown> {
  let config: ReturnType<typeof jornadaConfig>;
  try {
    config = jornadaConfig();
  } catch (error) {
    throw new ParticipanteRemoteError({ status: 500, message: (error as Error).message, fieldErrors: [] });
  }

  const response = await fetch(`${config.baseUrl}/v1${path}`, {
    method,
    headers: {
      "X-Api-Key": config.apiKey,
      ...actorHeader(operatorEmail),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const text = await response.text();
  let payload: unknown = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    // 401 = chave da Jornada errada; 502 = a Jornada não conseguiu falar com o COPSOQ (ou a
    // chave dela foi recusada). Configuração nossa, não erro do usuário.
    if (response.status === 401) {
      throw new ParticipanteRemoteError({
        status: 401,
        message: "Falha de autenticação com a Jornada. Verifique JORNADA_API_KEY no servidor.",
        fieldErrors: [],
      });
    }
    // Método e caminho no log: sem eles não há como saber qual chamada falhou.
    console.error(
      `[participantes] ${method} /v1${path} respondeu ${response.status}`,
      typeof payload === "object" && payload !== null ? payload : {},
    );
    throw new ParticipanteRemoteError(parseParticipanteApiError(response.status, payload));
  }

  return payload;
}

export async function listParticipantes(avaliacaoId: string): Promise<ParticipanteListItem[]> {
  const payload = await callParticipanteApi({ method: "GET", path: `/campaigns/${avaliacaoId}/participants` });
  // Array vazio = avaliação existe e ninguém foi importado. Não é erro.
  return Array.isArray(payload) ? (payload as ParticipanteListItem[]) : [];
}

// Dados pessoais sem máscara: vai com o ator, para a Jornada conferir a permissão de participantes.
export async function getParticipante(
  avaliacaoId: string,
  participanteId: string,
  operatorEmail?: string | null,
): Promise<Participante> {
  const payload = await callParticipanteApi({
    method: "GET",
    path: `/campaigns/${avaliacaoId}/participants/${participanteId}`,
    operatorEmail,
  });
  return payload as Participante;
}

// Linha do tempo completa de uma pessoa. Chaveia pelos DOIS ids: a API responde
// 404 quando o participante não pertence àquela avaliação, e é essa checagem que
// impede o painel de abrir o histórico de alguém de outra pesquisa passando um
// UUID solto. Lista vazia (200) = existe e nunca foi notificado, que é diferente
// de 404 — o painel diz uma coisa em cada caso.
export async function getParticipanteHistorico(
  avaliacaoId: string,
  participanteId: string,
  operatorEmail?: string | null,
): Promise<ParticipanteHistorico> {
  const payload = await callParticipanteApi({
    method: "GET",
    path: `/campaigns/${avaliacaoId}/participants/${participanteId}/history`,
    operatorEmail,
  });
  const events = (payload as ParticipanteHistorico)?.events;
  // A leitura toda depende de `events` ser array: um contrato que mude para
  // objeto derrubaria o `.map` da tela em vez de mostrar histórico vazio.
  return { ...(payload as ParticipanteHistorico), events: Array.isArray(events) ? events : [] };
}

export async function createParticipante(
  avaliacaoId: string,
  body: ParticipanteInput,
  operatorEmail?: string | null,
): Promise<Participante> {
  const payload = await callParticipanteApi({
    method: "POST",
    path: `/campaigns/${avaliacaoId}/participants`,
    body,
    operatorEmail,
  });
  return payload as Participante;
}

export async function updateParticipante(
  avaliacaoId: string,
  participanteId: string,
  body: ParticipanteInput,
  operatorEmail?: string | null,
): Promise<Participante> {
  const payload = await callParticipanteApi({
    method: "PATCH",
    path: `/campaigns/${avaliacaoId}/participants/${participanteId}`,
    body,
    operatorEmail,
  });
  return payload as Participante;
}

export async function desativarParticipante(
  avaliacaoId: string,
  participanteId: string,
  operatorEmail?: string | null,
): Promise<ParticipanteDesativacao> {
  const payload = await callParticipanteApi({
    method: "POST",
    path: `/campaigns/${avaliacaoId}/participants/${participanteId}/deactivate`,
    operatorEmail,
  });
  return payload as ParticipanteDesativacao;
}
