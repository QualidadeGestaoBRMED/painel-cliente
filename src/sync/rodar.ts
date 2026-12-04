// Sync do snapshot do Pipefy (cópia do `npm run sync` do painel-copsoq), rodando como script Node.
// Grava as tabelas dashboard_* do DATABASE_URL, as mesmas que o painel lê.
//
//   npm run sync              incremental: ARQUIVO revisado pelos IDs em cache
//   npm run sync -- --full    repagina também a fase ARQUIVO
//   npm run sync -- --fresh   --full + ignora o cache: rebusca detalhes e histórico de todo card (~1h+)
//
// Diferenças para o do painel-copsoq: guarda também `array_value`, `filled_at` e `updated_at` dos campos e
// `lastTimeIn` das fases; ao terminar, marca `deleted_at` nos cards que o Pipefy não encontra mais.
//
// Em produção roda pelo GitHub Actions (.github/workflows/sync-snapshot.yml), no lugar do sync do
// painel-copsoq: os dois gravando as mesmas tabelas se sobrescreveriam. Fora dele, só grava em banco
// local; para outro banco, SYNC_BANCO_REMOTO=permitir.
//
// Precisa de DATABASE_URL e PIPEFY_TOKEN (lidos do .env.local quando existir).

import { NOMES, env } from "@/src/config";
import { readDashboardCache, writeDashboardCache } from "@/src/sync/data/dashboard-cache.data";
import { resolvePesquisaSnapshot } from "@/src/sync/services/pesquisa-snapshot.service";
import { marcarExcluidos } from "@/src/sync/data/excluidos";
import { syncDashboardUseCase } from "@/src/sync/use-cases/sync-dashboard.use-case";
import type {
  DashboardRow,
  DashboardSyncState,
  PesquisaSnapshotPayload,
} from "@/src/sync/types/dashboard";

function bancoLocal(url: string) {
  return /@(localhost|127\.0\.0\.1)[:/]/.test(url);
}

async function main() {
  const startedAt = Date.now();
  // --full repagina também a fase ARQUIVO (lento) em vez de revisá-la só pelos IDs em cache.
  // --fresh ignora o cache do snapshot anterior: todo card e todo histórico é rebuscado,
  // mesmo sem mudança no updated_at. O snapshot atual segue no ar até o novo ser gravado.
  const freshSync = process.argv.includes("--fresh");
  const forceFullSync = freshSync || process.argv.includes("--full");

  // Carrega o .env.local (o Next faz isso sozinho, o tsx não). Variáveis já no ambiente valem mais.
  try {
    process.loadEnvFile(".env.local");
  } catch {
    /* sem .env.local: usa o ambiente já presente */
  }

  for (const [nome, valor] of [[NOMES.bancoUrl, env.bancoUrl()], [NOMES.pipefyToken, env.pipefyToken()]] as const) {
    if (!valor) {
      console.error(`[sync] variável de ambiente obrigatória ausente: ${nome}`);
      process.exit(1);
    }
  }
  if (!bancoLocal(env.bancoUrl()) && !env.syncBancoRemotoPermitido()) {
    console.error(
      `[sync] ${NOMES.bancoUrl} não é um banco local. Em produção o snapshot ainda é gravado pelo painel-copsoq; ` +
        `para gravar mesmo assim, ${NOMES.syncBancoRemoto}=permitir.`,
    );
    process.exit(1);
  }

  const previousCache = await readDashboardCache({ includeSyncState: true }).catch((error) => {
    console.warn(
      `[run-sync] não foi possível ler o snapshot anterior: ${error instanceof Error ? error.message : error}`,
    );
    return null;
  });

  const rows: DashboardRow[] = [];
  let totals = { scanned: 0, filtered: 0, detailed: 0 };
  let pesquisaSnapshot: PesquisaSnapshotPayload | null = null;
  let pesquisaItemsCount = 0;
  let syncState: DashboardSyncState | null = null;
  const errors: Array<{ cardId: string; message: string }> = [];
  const timings: Record<string, number> = {};

  await syncDashboardUseCase({
    onConnection: () => {},
    onTotals: (next) => {
      totals = next;
    },
    onRow: (row) => {
      rows.push(row);
    },
    onCardError: (cardId, message) => {
      errors.push({ cardId, message });
    },
    onPesquisaSnapshot: (snapshot) => {
      pesquisaSnapshot = snapshot;
      pesquisaItemsCount = snapshot.items.length;
    },
    onSyncState: (state) => {
      syncState = state;
    },
    onTiming: (key, ms) => {
      timings[key] = ms;
    },
    previousSyncState: freshSync ? null : (previousCache?.syncState ?? null),
    // Único jeito de saber quais pesquisas COPSOQ ainda existem; sem isso, card
    // excluído nunca some do painel. Ver fix das pesquisas fantasma.
    useGlobalCopsoqScan: true,
    forceArchiveSeed: forceFullSync,
    knownRoadmapCardIds: freshSync || previousCache?.syncState
      ? []
      : Array.from(
          new Set(
            (previousCache?.rows ?? [])
              .flatMap((row) => [row.rootCardId, row.executionCardId])
              .filter(Boolean),
          ),
        ),
  });

  await writeDashboardCache({
    rows,
    totals,
    pesquisaSnapshot: resolvePesquisaSnapshot(previousCache?.pesquisaSnapshot, pesquisaSnapshot),
    syncState,
  }, { regravarTudo: freshSync });

  const exclusoes = await marcarExcluidos(env.pipefyToken());

  console.log(
    JSON.stringify({
      event: "run_sync_finished",
      ts: new Date().toISOString(),
      mode: freshSync ? "fresh" : forceFullSync ? "full" : "incremental",
      tookMs: Date.now() - startedAt,
      timings,
      rows: rows.length,
      pesquisaItems: pesquisaItemsCount,
      errors: errors.length,
      // Quais cards falharam e por quê: sem isso, o resumo só diz quantos.
      cardsComErro: errors.slice(0, 50),
      exclusoes,
    }),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`[sync] falha: ${error instanceof Error ? error.stack : error}`);
    process.exit(1);
  });
