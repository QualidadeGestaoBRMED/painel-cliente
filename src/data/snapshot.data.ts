import "server-only";

import { snapshotDb } from "@/src/data/db";
import { CAMPO, type CardDoPipefy } from "@/src/core/services/aep-fatos.service";
import type { DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";

// Leitura do snapshot do Pipefy que o sync do painel-copsoq grava (a cada 30 min) no Neon.
// Só SELECT: quem escreve essas tabelas é o painel-copsoq. Em vez da fotografia inteira
// (`dashboard_cache`, vários MB), lê das tabelas concretas só as linhas de um grupo.

const CACHE_KEY = "nr1-dashboard-v1";

export type SnapshotDoGrupo = {
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
  // Cards pai e filho do grupo (dashboard_pipefy_cards): fase, histórico e os campos que as regras leem.
  // O pai não é linha do snapshot (as linhas são os filhos); os dados dele estão só nessa tabela.
  cards: Record<string, CardDoPipefy>;
  atualizadoEm: string | null;
};

// Só os campos que as regras da jornada leem, para não trazer o card inteiro.
const CAMPOS_LIDOS = [
  CAMPO.dataDaVisita,
  CAMPO.relatorioDaVisita,
  CAMPO.documentoSeguranca,
  CAMPO.prazoDeEntrega,
  CAMPO.servicoRdt,
  CAMPO.objetivoDaAnalise,
  CAMPO.servicoMapeamento,
  ...Object.values(CAMPO.laudo),
];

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
  const cardIds = [...new Set(rows.flatMap((row) => [row.id, row.rootCardId].filter(Boolean)))];
  const [pesquisas, cards] = await Promise.all([
    // Só pesquisas ligadas a um card do pipe SST do grupo. Pesquisa sem pai no Pipefy é teste e fica de fora,
    // mesmo com o nome do grupo.
    db.query<{ item_json: PesquisaSnapshotItem }>(
      "select item_json from dashboard_pesquisa_snapshot_items where item_json->'parentIds' ?| $1::text[]",
      [cardIds],
    ),
    // `filled_at` (quando o campo foi preenchido) só vem quando o sync passar a gravá-lo.
    db.query<CardLinha>(
      `select card_id, current_phase, phases_history_json as fases,
              (select jsonb_agg(jsonb_build_object('id', f->'field'->>'id', 'valor', f->>'report_value', 'preenchido_em', f->>'filled_at'))
                 from jsonb_array_elements(fields_json) f where f->'field'->>'id' = any($2::text[])) as campos
         from dashboard_pipefy_cards where card_id = any($1::text[])`,
      [cardIds, CAMPOS_LIDOS],
    ),
  ]);
  return {
    rows,
    pesquisaItems: pesquisas.rows.map((linha) => linha.item_json),
    cards: Object.fromEntries(cards.rows.map((linha) => [linha.card_id, cardDaLinha(linha)])),
    atualizadoEm,
  };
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
// Pesquisa sem pai no Pipefy é teste e não serve de pista.
export async function gruposDasPesquisas(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const { rows } = await snapshotDb().query<{ grupo: string }>(
    "select distinct item_json->>'grupoEmpresa' as grupo from dashboard_pesquisa_snapshot_items where card_id = any($1::text[]) and item_json->>'grupoEmpresa' is not null and jsonb_array_length(item_json->'parentIds') > 0",
    [ids],
  );
  return rows.map((linha) => linha.grupo);
}
