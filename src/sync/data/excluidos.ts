import { getPool } from "@/src/sync/data/dashboard-cache.data";

// Cards que o Pipefy não encontra mais ficam com `deleted_at` em vez de saírem da tabela, e quem lê o
// snapshot os ignora. Sem isso, card excluído no Pipefy continuava no banco (o sync só faz upsert) e
// voltava ao estado anterior do sync incremental.
//
// O Pipefy responde card excluído com `null` e o erro PERMISSION_DENIED ("Acesso negado"); não há como
// separar "não existe" de "sem acesso". Como o token lê todos os pipes do snapshot, PERMISSION_DENIED
// conta como excluído. Qualquer outro erro (rede, 5xx, limite) não marca nada: só o lote é pulado.

const ENDPOINT = "https://api.pipefy.com/graphql";
const LOTE = 50;

type Resposta = {
  data?: Record<string, { id: string } | null> | null;
  errors?: Array<{ path?: string[]; extensions?: { code?: string } }>;
};

const espera = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Uma consulta ao Pipefy, tentando de novo em limite (429), erro do servidor (5xx) ou de rede, com espera
// crescente. Depois de um sync o limite costuma estar estourado. null: não deu para consultar.
async function consultar(consulta: string, token: string): Promise<Resposta | null> {
  for (let tentativa = 0; tentativa < 6; tentativa += 1) {
    try {
      const resposta = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query: consulta }),
        signal: AbortSignal.timeout(30_000),
      });
      if (resposta.ok) return (await resposta.json().catch(() => null)) as Resposta | null;
      if (resposta.status !== 429 && resposta.status < 500) return null;
    } catch {
      // rede: tenta de novo
    }
    await espera(2_000 * 2 ** tentativa);
  }
  return null;
}

// Para cada id do lote: true existe, false excluído, ausente quando não deu para saber.
async function existencia(ids: string[], token: string): Promise<Map<string, boolean>> {
  const corpo = await consultar(`{ ${ids.map((id, i) => `c${i}: card(id: "${id}") { id }`).join("\n")} }`, token);
  if (!corpo) return new Map();
  const negados = new Set(
    (corpo.errors ?? []).filter((erro) => erro.extensions?.code === "PERMISSION_DENIED").map((erro) => erro.path?.[0]),
  );
  const resultado = new Map<string, boolean>();
  ids.forEach((id, i) => {
    const apelido = `c${i}`;
    if (corpo.data?.[apelido]) resultado.set(id, true);
    else if (negados.has(apelido)) resultado.set(id, false);
  });
  return resultado;
}

export type Exclusoes = { conferidos: number; excluidos: number; restaurados: number; semResposta: number };

// Confere todos os cards do banco no Pipefy e marca (ou desmarca) `deleted_at`.
export async function marcarExcluidos(token: string): Promise<Exclusoes> {
  const pool = getPool();
  const { rows } = await pool.query<{ card_id: string; deleted_at: Date | null }>(
    "select card_id, deleted_at from dashboard_pipefy_cards",
  );
  const marcadoAntes = new Map(rows.map((linha) => [linha.card_id, Boolean(linha.deleted_at)]));
  const excluir: string[] = [];
  const restaurar: string[] = [];
  let semResposta = 0;

  const ids = rows.map((linha) => linha.card_id).filter((id) => /^\d+$/.test(id));
  for (let i = 0; i < ids.length; i += LOTE) {
    const lote = ids.slice(i, i + LOTE);
    const respostas = await existencia(lote, token);
    // Folga entre lotes para não estourar o limite da API.
    await espera(500);
    for (const id of lote) {
      const existe = respostas.get(id);
      if (existe === undefined) semResposta += 1;
      else if (!existe && !marcadoAntes.get(id)) excluir.push(id);
      else if (existe && marcadoAntes.get(id)) restaurar.push(id);
    }
  }

  if (excluir.length) await pool.query("update dashboard_pipefy_cards set deleted_at = now() where card_id = any($1::text[])", [excluir]);
  if (restaurar.length) await pool.query("update dashboard_pipefy_cards set deleted_at = null where card_id = any($1::text[])", [restaurar]);
  return { conferidos: ids.length, excluidos: excluir.length, restaurados: restaurar.length, semResposta };
}
