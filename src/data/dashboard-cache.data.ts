import "server-only";

import { Pool } from "pg";

import type { DashboardRow, PesquisaSnapshotPayload } from "@/src/types/dashboard";

const CACHE_KEY = "nr1-dashboard-v1";

type DashboardTotals = {
  scanned: number;
  filtered: number;
  detailed: number;
};

export type DashboardCachePayload = {
  rows: DashboardRow[];
  totals: DashboardTotals;
  pesquisaSnapshot: PesquisaSnapshotPayload | null;
};

export type PersistedDashboardCache = DashboardCachePayload & {
  updatedAt: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __dashboardPgPool: Pool | undefined;
}

// Aceita DATABASE_URL e POSTGRES_URL para funcionar tanto localmente quanto em provedores que usam outro nome.
function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
}

// Pool global evita recriar conexões PostgreSQL a cada hot reload/request no Next.
function getPool() {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error("DATABASE_URL ausente no .env.");
  }

  if (!globalThis.__dashboardPgPool) {
    globalThis.__dashboardPgPool = new Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }

  return globalThis.__dashboardPgPool;
}

// Cria as duas tabelas usadas pelo painel:
// dashboard_cache guarda o snapshot; dashboard_cache_refresh_lock evita sync duplicado.
async function ensureSchema() {
  await getPool().query(`
    create table if not exists dashboard_cache (
      cache_key text primary key,
      payload jsonb not null,
      updated_at timestamptz not null default now()
    )
  `);

  await getPool().query(`
    create table if not exists dashboard_cache_refresh_lock (
      cache_key text primary key,
      locked_until timestamptz not null
    )
  `);
}

// Retorna a última fotografia consolidada, incluindo o horário exibido no header.
export async function readDashboardCache(): Promise<PersistedDashboardCache | null> {
  await ensureSchema();
  const result = await getPool().query<{ payload: DashboardCachePayload; updated_at: Date }>(
    `
      select payload, updated_at
      from dashboard_cache
      where cache_key = $1
      limit 1
    `,
    [CACHE_KEY],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    ...row.payload,
    updatedAt: row.updated_at.toISOString(),
  };
}

// Sobrescreve o snapshot inteiro. O dashboard sempre lê a fotografia mais recente.
export async function writeDashboardCache(payload: DashboardCachePayload) {
  await ensureSchema();
  await getPool().query(
    `
      insert into dashboard_cache (cache_key, payload, updated_at)
      values ($1, $2::jsonb, now())
      on conflict (cache_key)
      do update set payload = excluded.payload, updated_at = now()
    `,
    [CACHE_KEY, JSON.stringify(payload)],
  );
}

// Reserva a carga pesada do Pipefy por alguns minutos. Se outra sessão já reservou, retorna false.
export async function claimDashboardCacheRefresh(lockForMs = 9 * 60 * 1000) {
  await ensureSchema();
  const result = await getPool().query(
    `
      insert into dashboard_cache_refresh_lock (cache_key, locked_until)
      values ($1, now() + ($2::text || ' milliseconds')::interval)
      on conflict (cache_key)
      do update set locked_until = excluded.locked_until
      where dashboard_cache_refresh_lock.locked_until < now()
      returning locked_until
    `,
    [CACHE_KEY, lockForMs],
  );

  return (result.rowCount ?? 0) > 0;
}
