import "server-only";

import { db } from "@/src/infra/db";

export type Limite = { janelaMs: number; max: number };
export type ResultadoDoLimite = { permitido: true } | { permitido: false; tenteEmSegundos: number };

// Conta uma tentativa na chave e diz se ainda cabe na janela (fixa: começa na primeira tentativa e, ao
// vencer, recomeça do zero). Um único upsert atômico, então duas instâncias não contam a mesma vaga.
export async function limitar(chave: string, { janelaMs, max }: Limite): Promise<ResultadoDoLimite> {
  const { rows } = await db().query<{ hits: number; restante_ms: string }>(
    `insert into rate_limits as r (key, window_started_at, hits) values ($1, now(), 1)
     on conflict (key) do update set
       window_started_at = case when r.window_started_at <= now() - make_interval(secs => $2 / 1000.0) then now() else r.window_started_at end,
       hits = case when r.window_started_at <= now() - make_interval(secs => $2 / 1000.0) then 1 else r.hits + 1 end
     returning hits, extract(epoch from (window_started_at + make_interval(secs => $2 / 1000.0) - now())) * 1000 as restante_ms`,
    [chave, janelaMs],
  );
  // De vez em quando, apaga as janelas vencidas há mais de um dia (a tabela não cresce sem fim).
  if (Math.random() < 0.01) void db().query("delete from rate_limits where window_started_at < now() - interval '1 day'").catch(() => {});
  const { hits, restante_ms } = rows[0];
  if (hits <= max) return { permitido: true };
  return { permitido: false, tenteEmSegundos: Math.max(1, Math.ceil(Number(restante_ms) / 1000)) };
}
