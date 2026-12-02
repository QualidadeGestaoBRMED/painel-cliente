import "server-only";

import { db } from "@/src/infra/db";
import type { CardDoPipefy, DashboardRow, PesquisaSnapshotItem } from "@/src/fontes/pipefy/tipos";

// Leitura do snapshot do Pipefy que o sync do painel-copsoq grava (a cada 30 min) no mesmo banco
// (DATABASE_URL).
// Só SELECT: quem escreve essas tabelas é o painel-copsoq. Em vez da fotografia inteira
// (`dashboard_cache`, vários MB), lê das tabelas concretas só as linhas dos cards pai pedidos.

const CACHE_KEY = "nr1-dashboard-v1";

// Linha (`r`) cujo card filho ou pai foi excluído no Pipefy (deleted_at, migrations/0004) não entra.
const SEM_EXCLUIDOS = `not exists (
  select 1 from dashboard_pipefy_cards c
   where c.deleted_at is not null and c.card_id in (r.row_id, nullif(r.root_card_id, ''))
)`;

export type SnapshotDoGrupo = {
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
  // Cards pai e filho do grupo (dashboard_pipefy_cards): fase, histórico e os campos que as regras leem.
  // O pai não é linha do snapshot (as linhas são os filhos); os dados dele estão só nessa tabela.
  cards: Record<string, CardDoPipefy>;
  atualizadoEm: string | null;
};

type CardLinha = {
  card_id: string;
  current_phase: string | null;
  fases: Array<{ phase?: { name?: string }; firstTimeIn?: string | null; lastTimeIn?: string | null; lastTimeOut?: string | null }>;
  campos: Array<{ id: string; valor: string | null; preenchido_em: string | null }> | null;
};

function cardDaLinha(linha: CardLinha): CardDoPipefy {
  const fases = (linha.fases ?? []).map((fase) => ({
    nome: fase.phase?.name ?? "",
    entrada: fase.firstTimeIn ?? null,
    // lastTimeIn só vem quando o sync passar a pedi-lo ao Pipefy.
    ultimaEntrada: fase.lastTimeIn ?? null,
    saida: fase.lastTimeOut ?? null,
  }));
  return {
    id: linha.card_id,
    faseAtual: linha.current_phase,
    criadoEm: fases.filter((fase) => fase.nome === "Start form" && fase.entrada).map((fase) => fase.entrada as string).sort()[0] ?? null,
    fases,
    campos: Object.fromEntries(
      (linha.campos ?? []).map((campo) => [campo.id, { valor: campo.valor ?? "", preenchidoEm: campo.preenchido_em }]),
    ),
  };
}

// Carimbo da última sincronização: muda só quando o sync regrava o snapshot.
export async function snapshotAtualizadoEm(): Promise<string | null> {
  const { rows } = await db().query<{ updated_at: Date }>(
    "select updated_at from dashboard_cache where cache_key = $1",
    [CACHE_KEY],
  );
  return rows[0]?.updated_at.toISOString() ?? null;
}

// Cards pai do snapshot (o card raiz de cada linha), com a etiqueta de cada linha, para quem pede aplicar
// o recorte NR-01.
export async function paisDoSnapshot(): Promise<Array<{ pai: string; etiqueta: string | null }>> {
  const { rows } = await db().query<{ pai: string; etiqueta: string | null }>(
    `select distinct coalesce(nullif(r.root_card_id, ''), r.row_id) as pai, r.row_json->>'etiqueta' as etiqueta
       from dashboard_rows r where ${SEM_EXCLUIDOS}`,
  );
  return rows;
}

async function lerPais(pais: string[], campos: string[]): Promise<SnapshotDoGrupo> {
  const banco = db();
  const [linhas, atualizadoEm] = await Promise.all([
    banco.query<{ row_json: DashboardRow }>(
      `select r.row_json from dashboard_rows r where coalesce(nullif(r.root_card_id, ''), r.row_id) = any($1::text[]) and ${SEM_EXCLUIDOS}`,
      [pais],
    ),
    snapshotAtualizadoEm(),
  ]);
  const rows = linhas.rows.map((linha) => linha.row_json);
  const cardIds = [...new Set([...pais, ...rows.map((row) => row.id)])];
  const [pesquisas, cards] = await Promise.all([
    // Só pesquisas ligadas a um card do pipe SST (filho ou pai). Pesquisa sem pai no Pipefy fica de fora.
    banco.query<{ item_json: PesquisaSnapshotItem }>(
      `select p.item_json from dashboard_pesquisa_snapshot_items p
        where p.item_json->'parentIds' ?| $1::text[]
          and not exists (select 1 from dashboard_pipefy_cards c where c.card_id = p.card_id and c.deleted_at is not null)`,
      [cardIds],
    ),
    // `filled_at` vem do sync deste repo; snapshot gravado só pelo painel-copsoq não o tem.
    banco.query<CardLinha>(
      `select card_id, current_phase, phases_history_json as fases,
              (select jsonb_agg(jsonb_build_object('id', f->'field'->>'id', 'valor', f->>'report_value', 'preenchido_em', f->>'filled_at'))
                 from jsonb_array_elements(fields_json) f where f->'field'->>'id' = any($2::text[])) as campos
         from dashboard_pipefy_cards where card_id = any($1::text[]) and deleted_at is null`,
      [cardIds, campos],
    ),
  ]);
  return {
    rows,
    pesquisaItems: pesquisas.rows.map((linha) => linha.item_json),
    cards: Object.fromEntries(cards.rows.map((linha) => [linha.card_id, cardDaLinha(linha)])),
    atualizadoEm,
  };
}

// Por processo, validado pelo carimbo: conferir o carimbo é uma consulta de bytes, reler não.
const memo = new Map<string, Promise<SnapshotDoGrupo>>();

// Linhas (filhos), pesquisas e cards de um conjunto de cards pai. `campos`: os ids dos campos dos cards
// que quem pede vai ler (o card inteiro é grande).
export async function snapshotDosPais(pais: string[], campos: string[]): Promise<SnapshotDoGrupo> {
  const atualizadoEm = await snapshotAtualizadoEm();
  const chave = `${atualizadoEm}|${[...pais].sort().join(",")}|${campos.join(",")}`;
  let leitura = memo.get(chave);
  if (!leitura) {
    // Carimbo novo invalida o que foi lido antes dele.
    for (const antiga of memo.keys()) if (!antiga.startsWith(`${atualizadoEm}|`)) memo.delete(antiga);
    leitura = lerPais(pais, campos);
    leitura.catch(() => memo.delete(chave));
    memo.set(chave, leitura);
  }
  return leitura;
}
