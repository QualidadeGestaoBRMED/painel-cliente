import "server-only";

import { appDb } from "@/src/infra/db";

// O que cada e-mail já viu no sino (painel_cliente_notificacoes_lidas, migrations/0001).

export async function notificacoesLidas(email: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { rows } = await appDb().query<{ notificacao_id: string }>(
    "select notificacao_id from painel_cliente_notificacoes_lidas where email = $1 and notificacao_id = any($2::text[])",
    [email, ids],
  );
  return new Set(rows.map((linha) => linha.notificacao_id));
}

export async function marcarNotificacoesLidas(email: string, ids: string[]) {
  if (ids.length === 0) return;
  await appDb().query(
    `insert into painel_cliente_notificacoes_lidas (email, notificacao_id)
     select $1, unnest($2::text[]) on conflict do nothing`,
    [email, ids],
  );
}
