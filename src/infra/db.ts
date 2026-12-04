import "server-only";

import { Pool } from "pg";
import { NOMES, env } from "@/src/config";

// Um banco só (DATABASE_URL): o do painel-copsoq, que guarda o snapshot do Pipefy (tabelas dashboard_*,
// gravadas pelo sync dele e só lidas aqui) e as tabelas deste painel (groups, client_access, staff_users, settings…, das migrations).
declare global {
  var __painelPool: Pool | undefined;
}

export function db() {
  if (!globalThis.__painelPool) {
    const url = env.bancoUrl();
    if (!url) throw new Error(`Configure ${NOMES.bancoUrl}.`);
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    globalThis.__painelPool = new Pool({ connectionString: url, max: 5, ssl: local ? false : { rejectUnauthorized: false } });
  }
  return globalThis.__painelPool;
}
