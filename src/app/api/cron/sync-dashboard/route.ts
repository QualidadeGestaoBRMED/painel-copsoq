import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { readDashboardCache, writeDashboardCache } from "@/src/data/dashboard-cache.data";
import { syncDashboardUseCase } from "@/src/core/use-cases/sync-dashboard.use-case";
import type {
  DashboardRow,
  DashboardSyncState,
  PesquisaSnapshotItem,
  PesquisaSnapshotPayload,
} from "@/src/types/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Mantém uma margem clara para a chamada agendada pelo GitHub Actions.
export const maxDuration = 300;

type SyncTotals = { scanned: number; filtered: number; detailed: number };

function mergePesquisaSnapshots(
  previous: PesquisaSnapshotPayload | null | undefined,
  next: PesquisaSnapshotPayload | null,
): PesquisaSnapshotPayload | null {
  if (!previous) return next;
  if (!next) return previous;
  if (previous.status !== "ready" || next.status !== "ready") return next.status === "ready" ? next : previous;

  const itemsById = new Map<string, PesquisaSnapshotItem>();
  previous.items.forEach((item) => itemsById.set(item.id, item));
  next.items.forEach((item) => itemsById.set(item.id, item));

  const items = Array.from(itemsById.values());
  const tmValues = items
    .map((item) => item.tmLaudoCopsoqDias)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));

  return {
    status: "ready",
    items,
    tmLaudoCopsoqDias: tmValues.length
      ? Math.round(tmValues.reduce((acc, value) => acc + value, 0) / tmValues.length)
      : null,
  };
}

// Comparação constant-time: `!==` retorna mais rápido no primeiro byte
// diferente, o que permite adivinhar o secret por medição de tempo.
function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

// Rota chamada pelo agendador do GitHub Actions para manter o
// snapshot do dashboard atualizado sem depender do usuário abrir o painel.
// Protegida por CRON_SECRET via header `Authorization: Bearer <secret>`.
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json(
      { error: "CRON_SECRET não configurada no servidor." },
      { status: 500 },
    );
  }
  if (!safeEqual(auth, `Bearer ${expected}`)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const startedAt = Date.now();
  const forceFullSync = new URL(req.url).searchParams.get("full") === "1";
  const timings: Record<string, number> = {};
  const markTiming = (key: string, since: number) => {
    timings[key] = Date.now() - since;
  };
  const previousCacheStartedAt = Date.now();
  const previousCache = await readDashboardCache({ includeSyncState: true }).catch((error) => {
    console.warn(
      JSON.stringify({
        event: "cron_previous_cache_unavailable",
        ts: new Date().toISOString(),
        message: error instanceof Error ? error.message : "Falha ao ler snapshot anterior.",
      }),
    );
    return null;
  });
  markTiming("readPreviousCacheMs", previousCacheStartedAt);
  const rows: DashboardRow[] = [];
  let totals: SyncTotals = { scanned: 0, filtered: 0, detailed: 0 };
  let pesquisaSnapshot: PesquisaSnapshotPayload | null = null;
  let syncState: DashboardSyncState | null = null;
  const errors: Array<{ cardId: string; message: string }> = [];

  try {
    const syncStartedAt = Date.now();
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
      onPesquisaSnapshot: (snapshot: {
        status: "ready" | "degraded";
        items: PesquisaSnapshotItem[];
        tmLaudoCopsoqDias: number | null;
      }) => {
        pesquisaSnapshot = snapshot;
      },
      onSyncState: (state) => {
        syncState = state;
      },
      previousSyncState: previousCache?.syncState ?? null,
      useGlobalCopsoqScan: forceFullSync || !previousCache,
      knownRoadmapCardIds: previousCache?.syncState
        ? []
        : Array.from(
            new Set(
              (previousCache?.rows ?? [])
                .flatMap((row) => [row.rootCardId, row.executionCardId])
                .filter(Boolean),
            ),
          ),
    });
    markTiming("syncPipefyMs", syncStartedAt);

    const writeStartedAt = Date.now();
    await writeDashboardCache({
      rows,
      totals,
      pesquisaSnapshot: forceFullSync ? pesquisaSnapshot : mergePesquisaSnapshots(previousCache?.pesquisaSnapshot, pesquisaSnapshot),
      syncState,
    });
    markTiming("writeCacheMs", writeStartedAt);

    return NextResponse.json({
      ok: true,
      tookMs: Date.now() - startedAt,
      timings,
      rows: rows.length,
      totals,
      errors: errors.length,
      mode: forceFullSync || !previousCache ? "full" : "incremental",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha desconhecida no sync.";
    console.error(
      JSON.stringify({
        event: "cron_sync_failed",
        ts: new Date().toISOString(),
        message,
        tookMs: Date.now() - startedAt,
      }),
    );
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
