import "server-only";

import { Pool } from "pg";

// Dois bancos, que podem ser o mesmo Postgres:
//   SNAPSHOT_DATABASE_URL  o Neon do painel-copsoq, de onde só se lê o snapshot do Pipefy;
//   DATABASE_URL           o banco deste painel (acessos e notificações lidas).
// Sem SNAPSHOT_DATABASE_URL, o snapshot é lido do DATABASE_URL.
declare global {
  var __painelPools: Map<string, Pool> | undefined;
}

function pool(url: string) {
  globalThis.__painelPools ??= new Map();
  let existente = globalThis.__painelPools.get(url);
  if (!existente) {
    existente = new Pool({ connectionString: url, max: 5, ssl: url.includes("localhost") ? false : { rejectUnauthorized: false } });
    globalThis.__painelPools.set(url, existente);
  }
  return existente;
}

function env(nome: string) {
  return (process.env[nome] ?? "").trim();
}

export function appDb() {
  const url = env("DATABASE_URL");
  if (!url) throw new Error("Configure DATABASE_URL.");
  return pool(url);
}

export function snapshotDb() {
  const url = env("SNAPSHOT_DATABASE_URL") || env("DATABASE_URL");
  if (!url) throw new Error("Configure SNAPSHOT_DATABASE_URL.");
  return pool(url);
}
