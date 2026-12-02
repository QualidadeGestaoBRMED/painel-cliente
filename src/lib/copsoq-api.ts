import "server-only";

import type { AvaliacaoCopsoq, StatusCopsoq } from "@/src/core/services/aep-fatos.service";
import type { QuorumData } from "@/src/types/dashboard";
import type { ParticipanteListItem } from "@/src/types/participante";

// Cliente da API COPSOQ (as mesmas variáveis do painel-copsoq). Só leitura: quórum ao vivo,
// participantes (com e-mail e telefone mascarados pela própria API) e as avaliações de um grupo.
// A chave fica no servidor; o navegador fala só com as rotas /api deste painel.

export class CopsoqApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CopsoqApiError";
  }
}

function config() {
  const base = (process.env.BASE_URL_API_NR_01 ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.API_KEY_NR_01 ?? "").trim();
  // Sem fallback: falta de configuração falha alto em vez de cair num host qualquer.
  if (!base || !key) throw new CopsoqApiError("Configure BASE_URL_API_NR_01 e API_KEY_NR_01.", 500);
  return { base, key };
}

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const { base, key } = config();
  const url = new URL(`${base}/api/v2${path}`);
  for (const [nome, valor] of Object.entries(params)) url.searchParams.set(nome, valor);
  const response = await fetch(url, {
    headers: { "X-API-Key": key, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch((error: unknown) => {
    console.warn(`[copsoq] GET ${url.pathname} falhou: ${error instanceof Error ? error.message : error}`);
    throw new CopsoqApiError("O COPSOQ não respondeu.", 502);
  });
  if (!response.ok) {
    // O `detail` do COPSOQ fala do schema dele: vai para o log, e a tela recebe uma frase curta.
    console.warn(`[copsoq] GET ${url.pathname} respondeu ${response.status}: ${(await response.text()).slice(0, 300)}`);
    if (response.status === 404) throw new CopsoqApiError("Pesquisa não encontrada no COPSOQ.", 404);
    throw new CopsoqApiError("O COPSOQ não respondeu como esperado.", 502);
  }
  return (await response.json()) as T;
}

// Quórum por GHE e setor (`agrupamento=por_ghe_setor`), a mesma forma que o snapshot guarda.
export function statusQuorum(avaliacaoId: string) {
  return get<QuorumData>(`/cards/${avaliacaoId}/status-quorum`, { agrupamento: "por_ghe_setor" });
}

export async function listarParticipantes(avaliacaoId: string): Promise<ParticipanteListItem[]> {
  const corpo = await get<unknown>(`/participante/${avaliacaoId}`);
  // Array vazio = a avaliação existe e ninguém foi importado. Não é erro.
  return Array.isArray(corpo) ? (corpo as ParticipanteListItem[]) : [];
}

export type AvaliacaoDoGrupo = {
  avaliacao_id: number;
  group_id: string;
  group_name: string;
  empresa_id: string;
  empresa_name: string;
  status: string;
  created_at: string | null;
  quorum_reached_at: string | null;
};

// Avaliações com cliente registrado no COPSOQ (`avaliacao_cliente`). Pesquisas antigas, de antes
// desse registro, não aparecem aqui.
export async function avaliacoesDoGrupo(grupoId: string): Promise<AvaliacaoDoGrupo[]> {
  const todas: AvaliacaoDoGrupo[] = [];
  let cursor: number | null = null;
  do {
    const pagina: { items: AvaliacaoDoGrupo[]; next_cursor: number | null } = await get("/avaliacoes", {
      group_id: grupoId,
      limit: "500",
      ...(cursor ? { cursor: String(cursor) } : {}),
    });
    todas.push(...pagina.items);
    cursor = pagina.next_cursor;
  } while (cursor);
  return todas;
}

const STATUS: StatusCopsoq[] = ["agendada", "em_andamento", "em_avaliacao", "finalizado", "arquivado"];
const VALIDADE_MS = 60_000;
const emCache = new Map<string, { em: number; leitura: Promise<Map<string, AvaliacaoCopsoq>> }>();

// Avaliações do grupo por id, no formato das regras da jornada. O painel, o sino e a checagem de
// acesso pedem a mesma lista: fica 1 minuto em memória. Com o COPSOQ fora do ar, volta vazia e os
// questionários aparecem com erro até a próxima leitura.
export function avaliacoesParaAJornada(grupoId: string): Promise<Map<string, AvaliacaoCopsoq>> {
  const guardada = emCache.get(grupoId);
  if (guardada && Date.now() - guardada.em < VALIDADE_MS) return guardada.leitura;
  const leitura = avaliacoesDoGrupo(grupoId)
    .then(
      (itens) =>
        new Map(
          itens.map((item): [string, AvaliacaoCopsoq] => [
            String(item.avaliacao_id),
            {
              status: STATUS.includes(item.status as StatusCopsoq) ? (item.status as StatusCopsoq) : null,
              criadaEm: item.created_at,
              quorumEm: item.quorum_reached_at,
            },
          ]),
        ),
    )
    .catch((error: unknown) => {
      console.warn(`[copsoq] avaliações do grupo ${grupoId} indisponíveis: ${error instanceof Error ? error.message : error}`);
      emCache.delete(grupoId);
      return new Map<string, AvaliacaoCopsoq>();
    });
  emCache.set(grupoId, { em: Date.now(), leitura });
  return leitura;
}
