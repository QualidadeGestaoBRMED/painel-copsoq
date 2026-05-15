import { NextResponse } from "next/server";

import { writeDashboardCache } from "@/src/data/dashboard-cache.data";
import { syncDashboardUseCase } from "@/src/core/use-cases/sync-dashboard.use-case";
import type {
  DashboardRow,
  DashboardSyncState,
  PesquisaSnapshotItem,
  PesquisaSnapshotPayload,
} from "@/src/types/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Vercel Cron expira em 5min no plano free; mantemos margem confortável.
export const maxDuration = 300;

type SyncTotals = { scanned: number; filtered: number; detailed: number };

// Rota chamada pelo agendador (Vercel Cron, GitHub Actions, etc.) para manter o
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
  if (auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const startedAt = Date.now();
  const rows: DashboardRow[] = [];
  let totals: SyncTotals = { scanned: 0, filtered: 0, detailed: 0 };
  let pesquisaSnapshot: PesquisaSnapshotPayload | null = null;
  let syncState: DashboardSyncState | null = null;
  const errors: Array<{ cardId: string; message: string }> = [];

  try {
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
    });

    await writeDashboardCache({
      rows,
      totals,
      pesquisaSnapshot,
      syncState,
    });

    return NextResponse.json({
      ok: true,
      tookMs: Date.now() - startedAt,
      rows: rows.length,
      totals,
      errors: errors.length,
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
