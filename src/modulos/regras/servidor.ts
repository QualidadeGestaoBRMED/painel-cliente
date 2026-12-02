import "server-only";

import { db } from "@/src/infra/db";
import { CHAVE_GRAVADA, chaveDoCodigo, regrasCom, type Regras } from "@/src/modulos/regras/dominio";

export type RegraSalva = { chave: string; atualizadoPor: string; atualizadoEm: string };

const VALIDADE_MS = 60_000;
let emCache: { em: number; leitura: Promise<Regras> } | null = null;

// Regras em vigor (salvas por cima dos padrões). Ficam 1 minuto em memória: são lidas em toda montagem
// de painel.
export function regras(): Promise<Regras> {
  if (emCache && Date.now() - emCache.em < VALIDADE_MS) return emCache.leitura;
  const leitura = db()
    .query<{ key: string; value: unknown }>("select key, value from settings")
    .then((resultado) => regrasCom(Object.fromEntries(resultado.rows.map((linha) => [chaveDoCodigo(linha.key), linha.value]))));
  leitura.catch(() => {
    emCache = null;
  });
  emCache = { em: Date.now(), leitura };
  return leitura;
}

export async function alteracoesDasRegras(): Promise<RegraSalva[]> {
  const { rows } = await db().query<{ key: string; updated_by: string; updated_at: Date }>("select key, updated_by, updated_at from settings");
  return rows.map((linha) => ({ chave: chaveDoCodigo(linha.key), atualizadoPor: linha.updated_by, atualizadoEm: linha.updated_at.toISOString() }));
}

export async function salvarRegra(chave: keyof Regras, valor: unknown, por: string) {
  await db().query(
    `insert into settings (key, value, updated_by) values ($1, $2::jsonb, $3)
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`,
    [CHAVE_GRAVADA[chave], JSON.stringify(valor), por],
  );
  emCache = null;
}
