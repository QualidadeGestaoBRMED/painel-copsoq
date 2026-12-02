// Roda o sync do dashboard direto como script Node, sem passar pela função
// serverless da Vercel (que mata em maxDuration=300s, curto demais para o
// sync de ~11 min). É o que o GitHub Actions executa; localmente dá pra rodar
// com `npm run sync`.
//
// Modos:
//   npm run sync              incremental: ARQUIVO revisado pelos IDs em cache
//   npm run sync -- --full    repagina também a fase ARQUIVO
//   npm run sync -- --fresh   --full + ignora o cache: rebusca detalhes e histórico de
//                             todo card, mesmo com updated_at igual (lento, ~1h+)
//
// ⚠️  Grava no Neon de PRODUÇÃO (DATABASE_URL). Sobrescreve o snapshot atual.
//
// Precisa de: DATABASE_URL (ou POSTGRES_URL) e PIPEFY_TOKEN no ambiente.
// Roda sob `tsx --conditions=react-server` para o `server-only` resolver vazio.

import { readDashboardCache, writeDashboardCache } from "@/src/data/dashboard-cache.data";
import { resolvePesquisaSnapshot } from "@/src/core/services/pesquisa-snapshot.service";
import { syncDashboardUseCase } from "@/src/core/use-cases/sync-dashboard.use-case";
import type {
  DashboardRow,
  DashboardSyncState,
  PesquisaSnapshotPayload,
} from "@/src/types/dashboard";

async function main() {
  const startedAt = Date.now();
  // --full repagina também a fase ARQUIVO (lento) em vez de revisá-la só pelos IDs em cache.
  // --fresh ignora o cache do snapshot anterior: todo card e todo histórico é rebuscado,
  // mesmo sem mudança no updated_at. O snapshot atual segue no ar até o novo ser gravado.
  const freshSync = process.argv.includes("--fresh");
  const forceFullSync = freshSync || process.argv.includes("--full");

  // Local: carrega o .env (o Next faz isso sozinho, o tsx não). Em CI o arquivo
  // não existe e as variáveis chegam pelos secrets — por isso o erro é ignorado.
  try {
    process.loadEnvFile();
  } catch {
    /* sem .env: usa o ambiente já presente (secrets do CI) */
  }

  for (const key of ["DATABASE_URL", "PIPEFY_TOKEN"] as const) {
    // POSTGRES_URL é aceito como alias de DATABASE_URL pelo pool.
    if (key === "DATABASE_URL" && (process.env.DATABASE_URL || process.env.POSTGRES_URL)) continue;
    if (!process.env[key]) {
      console.error(`[run-sync] variável de ambiente obrigatória ausente: ${key}`);
      process.exit(1);
    }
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
  });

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
    }),
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`[run-sync] falha: ${error instanceof Error ? error.stack : error}`);
    process.exit(1);
  });
