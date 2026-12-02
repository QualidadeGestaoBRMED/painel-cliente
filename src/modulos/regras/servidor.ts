import "server-only";

import { appDb } from "@/src/infra/db";
import { regrasCom, type Regras } from "@/src/modulos/regras/dominio";

export type RegraSalva = { chave: string; atualizadoPor: string; atualizadoEm: string };

const VALIDADE_MS = 60_000;
let emCache: { em: number; leitura: Promise<Regras> } | null = null;

// Regras em vigor (salvas por cima dos padrões). Ficam 1 minuto em memória: são lidas em toda montagem
// de painel.
export function regras(): Promise<Regras> {
  if (emCache && Date.now() - emCache.em < VALIDADE_MS) return emCache.leitura;
  const leitura = appDb()
    .query<{ chave: string; valor: unknown }>("select chave, valor from painel_cliente_regras")
    .then((resultado) => regrasCom(Object.fromEntries(resultado.rows.map((linha) => [linha.chave, linha.valor]))));
  leitura.catch(() => {
    emCache = null;
  });
  emCache = { em: Date.now(), leitura };
  return leitura;
}

export async function alteracoesDasRegras(): Promise<RegraSalva[]> {
  const { rows } = await appDb().query<{ chave: string; atualizado_por: string; atualizado_em: Date }>(
    "select chave, atualizado_por, atualizado_em from painel_cliente_regras",
  );
  return rows.map((linha) => ({ chave: linha.chave, atualizadoPor: linha.atualizado_por, atualizadoEm: linha.atualizado_em.toISOString() }));
}

export async function salvarRegra(chave: string, valor: unknown, por: string) {
  await appDb().query(
    `insert into painel_cliente_regras (chave, valor, atualizado_por) values ($1, $2::jsonb, $3)
     on conflict (chave) do update set valor = excluded.valor, atualizado_por = excluded.atualizado_por, atualizado_em = now()`,
    [chave, JSON.stringify(valor), por],
  );
  emCache = null;
}
