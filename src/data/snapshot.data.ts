import "server-only";

import { snapshotDb } from "@/src/data/db";
import type { DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";

// Leitura do snapshot do Pipefy que o sync do painel-copsoq grava (a cada 30 min) no Neon.
// Só SELECT: quem escreve essas tabelas é o painel-copsoq. Em vez da fotografia inteira
// (`dashboard_cache`, vários MB), lê das tabelas concretas só as linhas de um grupo.

const CACHE_KEY = "nr1-dashboard-v1";

export type SnapshotDoGrupo = {
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
  atualizadoEm: string | null;
};

// Carimbo da última sincronização: muda só quando o sync regrava o snapshot.
export async function snapshotAtualizadoEm(): Promise<string | null> {
  const { rows } = await snapshotDb().query<{ updated_at: Date }>(
    "select updated_at from dashboard_cache where cache_key = $1",
    [CACHE_KEY],
  );
  return rows[0]?.updated_at.toISOString() ?? null;
}

// Grupos do snapshot com a etiqueta de cada linha, para o recorte NR-01 ser feito pela mesma regra do painel.
export async function gruposDoSnapshot(): Promise<Array<{ grupo: string; etiqueta: string | null }>> {
  const { rows } = await snapshotDb().query<{ grupo: string; etiqueta: string | null }>(
    "select distinct grupo_empresa as grupo, row_json->>'etiqueta' as etiqueta from dashboard_rows where grupo_empresa is not null",
  );
  return rows;
}

async function lerGrupo(grupo: string): Promise<SnapshotDoGrupo> {
  const db = snapshotDb();
  const [linhas, atualizadoEm] = await Promise.all([
    db.query<{ row_json: DashboardRow }>("select row_json from dashboard_rows where grupo_empresa = $1", [grupo]),
    snapshotAtualizadoEm(),
  ]);
  const rows = linhas.rows.map((linha) => linha.row_json);
  // A pesquisa entra pelo grupo dela ou por estar ligada a uma linha do grupo.
  const pesquisas = await db.query<{ item_json: PesquisaSnapshotItem }>(
    "select item_json from dashboard_pesquisa_snapshot_items where item_json->>'grupoEmpresa' = $1 or item_json->'parentIds' ?| $2::text[]",
    [grupo, rows.map((row) => row.id)],
  );
  return { rows, pesquisaItems: pesquisas.rows.map((linha) => linha.item_json), atualizadoEm };
}

// Por processo, validado pelo carimbo: conferir o carimbo é uma consulta de bytes, reler o grupo não.
const memo = new Map<string, Promise<SnapshotDoGrupo>>();

export async function snapshotDoGrupo(grupo: string): Promise<SnapshotDoGrupo> {
  const atualizadoEm = await snapshotAtualizadoEm();
  const chave = `${atualizadoEm}|${grupo}`;
  let leitura = memo.get(chave);
  if (!leitura) {
    // Carimbo novo invalida o que foi lido antes dele.
    for (const antiga of memo.keys()) if (!antiga.startsWith(`${atualizadoEm}|`)) memo.delete(antiga);
    leitura = lerGrupo(grupo);
    leitura.catch(() => memo.delete(chave));
    memo.set(chave, leitura);
  }
  return leitura;
}

// Grupo de cada pesquisa no snapshot, pelos ids das avaliações (o card da pesquisa é a avaliação do COPSOQ).
export async function gruposDasPesquisas(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const { rows } = await snapshotDb().query<{ grupo: string }>(
    "select distinct item_json->>'grupoEmpresa' as grupo from dashboard_pesquisa_snapshot_items where card_id = any($1::text[]) and item_json->>'grupoEmpresa' is not null",
    [ids],
  );
  return rows.map((linha) => linha.grupo);
}
