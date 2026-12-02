import "server-only";

import { db } from "@/src/infra/db";

// O que cada e-mail já viu no sino (tabela read_notifications).

export async function notificacoesLidas(email: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { rows } = await db().query<{ notification_id: string }>(
    "select notification_id from read_notifications where email = $1 and notification_id = any($2::text[])",
    [email, ids],
  );
  return new Set(rows.map((linha) => linha.notification_id));
}

export async function marcarNotificacoesLidas(email: string, ids: string[]) {
  if (ids.length === 0) return;
  await db().query(
    `insert into read_notifications (email, notification_id)
     select $1, unnest($2::text[]) on conflict do nothing`,
    [email, ids],
  );
}
