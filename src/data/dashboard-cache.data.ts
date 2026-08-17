import "server-only";

import { Pool, type PoolClient } from "pg";

import type {
  CardDetails,
  CardRelation,
  DashboardRow,
  DashboardSyncState,
  PesquisaSnapshotItem,
  PesquisaSnapshotPayload,
  PhaseHistory,
} from "@/src/types/dashboard";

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
  syncState?: DashboardSyncState | null;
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
// Exportado para os módulos de dados do reenvio compartilharem as conexões.
export function getPool() {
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

let schemaReady: Promise<void> | null = null;

// Cria as duas tabelas usadas pelo painel:
// tabelas concretas guardam cards/linhas; dashboard_cache mantém só a fotografia final da tela.
//
// Memoizado por processo (mesmo padrão de reenvio-security.data.ts): eram sete
// DDLs em série antes de *cada* leitura do snapshot, ou seja sete idas ao Neon
// só para confirmar tabelas que já existem. Um deploy novo ou cold start refaz.
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = createSchema().catch((error) => {
      // Permite nova tentativa no próximo request em vez de cachear a falha.
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

async function createSchema() {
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

  await getPool().query(`
    create table if not exists dashboard_pipefy_cards (
      card_id text primary key,
      title text not null,
      pipe_id text,
      current_phase text,
      pipefy_updated_at timestamptz,
      fields_json jsonb not null default '[]'::jsonb,
      phases_history_json jsonb not null default '[]'::jsonb,
      raw_json jsonb not null default '{}'::jsonb,
      fetched_at timestamptz not null default now()
    )
  `);

  await getPool().query(`
    create table if not exists dashboard_pipefy_card_relations (
      parent_card_id text not null,
      child_card_id text not null,
      relation_type text not null,
      updated_at timestamptz not null default now(),
      primary key (parent_card_id, child_card_id, relation_type)
    )
  `);

  await getPool().query(`
    create table if not exists dashboard_rows (
      row_id text primary key,
      root_card_id text not null,
      execution_card_id text not null,
      empresa text not null,
      grupo_empresa text,
      tipo_demanda text,
      fase_atual text,
      row_json jsonb not null,
      updated_at timestamptz not null default now()
    )
  `);

  await getPool().query(`
    create table if not exists dashboard_pesquisa_snapshot_items (
      card_id text primary key,
      item_json jsonb not null,
      updated_at timestamptz not null default now()
    )
  `);

  await getPool().query(`
    create table if not exists dashboard_snapshot_meta (
      cache_key text primary key,
      totals jsonb not null,
      pesquisa_status text,
      tm_laudo_copsoq_dias integer,
      updated_at timestamptz not null default now()
    )
  `);
}

function toDateOrNull(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function relationCards<T>(relations: CardRelation<T> | Array<CardRelation<T>> | null | undefined): T[] {
  if (!relations) return [];
  return (Array.isArray(relations) ? relations : [relations]).flatMap((relation) => relation.cards ?? []);
}

function relationItems<T extends { id: string }>(
  cardId: string,
  relations: CardRelation<T> | Array<CardRelation<T>> | null | undefined,
  relationType: string,
) {
  return relationCards(relations).map((card) => ({
    parentCardId: relationType === "parent" ? card.id : cardId,
    childCardId: relationType === "parent" ? cardId : card.id,
    relationType,
  }));
}

async function upsertPipefyCard(client: PoolClient, card: CardDetails, updatedAtFallback: string | null | undefined) {
  await client.query(
    `
      insert into dashboard_pipefy_cards (
        card_id,
        title,
        pipe_id,
        current_phase,
        pipefy_updated_at,
        fields_json,
        phases_history_json,
        raw_json,
        fetched_at
      )
      values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, now())
      on conflict (card_id)
      do update set
        title = excluded.title,
        pipe_id = excluded.pipe_id,
        current_phase = excluded.current_phase,
        pipefy_updated_at = excluded.pipefy_updated_at,
        fields_json = excluded.fields_json,
        phases_history_json = excluded.phases_history_json,
        raw_json = excluded.raw_json,
        fetched_at = now()
    `,
    [
      card.id,
      card.title,
      card.pipe?.id ?? null,
      card.current_phase?.name ?? null,
      toDateOrNull(card.updated_at ?? updatedAtFallback),
      JSON.stringify(card.fields ?? []),
      JSON.stringify(card.phases_history ?? []),
      JSON.stringify(card),
    ],
  );
}

async function upsertPipefyHistory(
  client: PoolClient,
  cardId: string,
  title: string,
  phasesHistory: PhaseHistory[],
  updatedAtFallback: string | null | undefined,
) {
  await client.query(
    `
      insert into dashboard_pipefy_cards (
        card_id,
        title,
        phases_history_json,
        raw_json,
        pipefy_updated_at,
        fetched_at
      )
      values ($1, $2, $3::jsonb, $4::jsonb, $5, now())
      on conflict (card_id)
      do update set
        title = coalesce(nullif(dashboard_pipefy_cards.title, ''), excluded.title),
        phases_history_json = excluded.phases_history_json,
        raw_json = dashboard_pipefy_cards.raw_json || excluded.raw_json,
        pipefy_updated_at = coalesce(dashboard_pipefy_cards.pipefy_updated_at, excluded.pipefy_updated_at),
        fetched_at = now()
    `,
    [
      cardId,
      title,
      JSON.stringify(phasesHistory ?? []),
      JSON.stringify({ id: cardId, title, phases_history: phasesHistory ?? [] }),
      toDateOrNull(updatedAtFallback),
    ],
  );
}

async function upsertRelations(client: PoolClient, card: CardDetails) {
  await client.query(
    `
      delete from dashboard_pipefy_card_relations
      where parent_card_id = $1 or child_card_id = $1
    `,
    [card.id],
  );

  const relations = [
    ...relationItems(card.id, card.parent_relations, "parent"),
    ...relationItems(card.id, card.child_relations, "child"),
  ];
  for (const relation of relations) {
    await client.query(
      `
        insert into dashboard_pipefy_card_relations (
          parent_card_id,
          child_card_id,
          relation_type,
          updated_at
        )
        values ($1, $2, $3, now())
        on conflict (parent_card_id, child_card_id, relation_type)
        do update set updated_at = now()
      `,
      [relation.parentCardId, relation.childCardId, relation.relationType],
    );
  }
}

async function readPersistedCardUpdatedAtById(client: PoolClient, cardIds: string[]) {
  if (!cardIds.length) return new Map<string, number | null>();
  const result = await client.query<{ card_id: string; pipefy_updated_at: Date | null }>(
    `
      select card_id, pipefy_updated_at
      from dashboard_pipefy_cards
      where card_id = any($1::text[])
    `,
    [cardIds],
  );

  return new Map(result.rows.map((row) => [row.card_id, row.pipefy_updated_at?.getTime() ?? null]));
}

function shouldSkipPersistedCard(
  persistedUpdatedAtById: Map<string, number | null>,
  cardId: string,
  nextUpdatedAt: number | null,
) {
  return (
    persistedUpdatedAtById.has(cardId) &&
    nextUpdatedAt !== null &&
    persistedUpdatedAtById.get(cardId) === nextUpdatedAt
  );
}

async function persistConcreteTables(client: PoolClient, payload: DashboardCachePayload) {
  const syncState = payload.syncState ?? null;
  const cardUpdatedAtById = syncState?.cardUpdatedAtById ?? {};

  if (syncState) {
    const detailCards = Object.values(syncState.detailsById ?? {});
    const persistedUpdatedAtById = await readPersistedCardUpdatedAtById(
      client,
      detailCards.map((card) => card.id),
    );

    for (const card of detailCards) {
      const nextUpdatedAt = toDateOrNull(card.updated_at ?? cardUpdatedAtById[card.id] ?? null)?.getTime() ?? null;
      if (shouldSkipPersistedCard(persistedUpdatedAtById, card.id, nextUpdatedAt)) continue;

      await upsertPipefyCard(client, card, cardUpdatedAtById[card.id] ?? null);
      await upsertRelations(client, card);
    }

    const historyUpdatedAtById = await readPersistedCardUpdatedAtById(
      client,
      Object.keys(syncState.copsoqHistoryById ?? {}),
    );

    for (const [cardId, history] of Object.entries(syncState.copsoqHistoryById ?? {})) {
      const nextUpdatedAt = toDateOrNull(cardUpdatedAtById[cardId] ?? null)?.getTime() ?? null;
      if (shouldSkipPersistedCard(historyUpdatedAtById, cardId, nextUpdatedAt)) continue;

      await upsertPipefyHistory(
        client,
        cardId,
        history.title,
        history.phases_history,
        cardUpdatedAtById[cardId] ?? null,
      );
    }
  }

  await client.query("delete from dashboard_rows");
  for (const row of payload.rows) {
    await client.query(
      `
        insert into dashboard_rows (
          row_id,
          root_card_id,
          execution_card_id,
          empresa,
          grupo_empresa,
          tipo_demanda,
          fase_atual,
          row_json,
          updated_at
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now())
        on conflict (row_id)
        do update set
          root_card_id = excluded.root_card_id,
          execution_card_id = excluded.execution_card_id,
          empresa = excluded.empresa,
          grupo_empresa = excluded.grupo_empresa,
          tipo_demanda = excluded.tipo_demanda,
          fase_atual = excluded.fase_atual,
          row_json = excluded.row_json,
          updated_at = now()
      `,
      [
        row.id,
        row.rootCardId,
        row.executionCardId,
        row.empresa,
        row.grupoEmpresa,
        row.tipoDemanda,
        row.faseAtual,
        JSON.stringify(row),
      ],
    );
  }

  await client.query("delete from dashboard_pesquisa_snapshot_items");
  for (const item of payload.pesquisaSnapshot?.items ?? []) {
    await client.query(
      `
        insert into dashboard_pesquisa_snapshot_items (
          card_id,
          item_json,
          updated_at
        )
        values ($1, $2::jsonb, now())
        on conflict (card_id)
        do update set
          item_json = excluded.item_json,
          updated_at = now()
      `,
      [item.id, JSON.stringify(item)],
    );
  }

  await client.query(
    `
      insert into dashboard_snapshot_meta (
        cache_key,
        totals,
        pesquisa_status,
        tm_laudo_copsoq_dias,
        updated_at
      )
      values ($1, $2::jsonb, $3, $4, now())
      on conflict (cache_key)
      do update set
        totals = excluded.totals,
        pesquisa_status = excluded.pesquisa_status,
        tm_laudo_copsoq_dias = excluded.tm_laudo_copsoq_dias,
        updated_at = now()
    `,
    [
      CACHE_KEY,
      JSON.stringify(payload.totals),
      payload.pesquisaSnapshot?.status ?? null,
      payload.pesquisaSnapshot?.tmLaudoCopsoqDias ?? null,
    ],
  );
}

async function buildPayloadFromConcreteTables(client: PoolClient): Promise<DashboardCachePayload> {
  const [rowsResult, pesquisaResult, metaResult] = await Promise.all([
    client.query<{ row_json: DashboardRow }>(
      `
        select row_json
        from dashboard_rows
        order by empresa asc, tipo_demanda asc, row_id asc
      `,
    ),
    client.query<{ item_json: PesquisaSnapshotItem }>(
      `
        select item_json
        from dashboard_pesquisa_snapshot_items
        order by card_id asc
      `,
    ),
    client.query<{
      totals: DashboardTotals;
      pesquisa_status: PesquisaSnapshotPayload["status"] | null;
      tm_laudo_copsoq_dias: number | null;
    }>(
      `
        select totals, pesquisa_status, tm_laudo_copsoq_dias
        from dashboard_snapshot_meta
        where cache_key = $1
        limit 1
      `,
      [CACHE_KEY],
    ),
  ]);

  const meta = metaResult.rows[0];
  const pesquisaItems = pesquisaResult.rows.map((row) => row.item_json);
  return {
    rows: rowsResult.rows.map((row) => row.row_json),
    totals: meta?.totals ?? { scanned: 0, filtered: 0, detailed: 0 },
    pesquisaSnapshot: meta?.pesquisa_status
      ? {
          status: meta.pesquisa_status,
          tmLaudoCopsoqDias: meta.tm_laudo_copsoq_dias,
          items: pesquisaItems,
        }
      : null,
  };
}

async function hasConcreteSnapshot(client: PoolClient) {
  const result = await client.query<{ exists: boolean }>(
    `
      select exists(select 1 from dashboard_rows limit 1) as exists
    `,
  );
  return result.rows[0]?.exists === true;
}

async function readSyncState(client: PoolClient): Promise<DashboardSyncState> {
  const [updatedAtResult, detailsResult, historyResult] = await Promise.all([
    client.query<{ card_id: string; pipefy_updated_at: Date | null }>(
      `
        select card_id, pipefy_updated_at
        from dashboard_pipefy_cards
      `,
    ),
    client.query<{ card_id: string; raw_json: CardDetails }>(
      `
        select card_id, raw_json
        from dashboard_pipefy_cards
        where raw_json ? 'fields'
          and raw_json ? 'phases_history'
      `,
    ),
    client.query<{ card_id: string; phases_history_json: PhaseHistory[]; title: string }>(
      `
        select card_id, phases_history_json, title
        from dashboard_pipefy_cards
        where jsonb_array_length(phases_history_json) > 0
      `,
    ),
  ]);

  const detailsById: DashboardSyncState["detailsById"] = {};
  const cardUpdatedAtById: DashboardSyncState["cardUpdatedAtById"] = {};
  const copsoqHistoryById: DashboardSyncState["copsoqHistoryById"] = {};

  updatedAtResult.rows.forEach((row) => {
    cardUpdatedAtById[row.card_id] = row.pipefy_updated_at?.toISOString() ?? null;
  });

  detailsResult.rows.forEach((row) => {
    detailsById[row.card_id] = row.raw_json;
  });

  historyResult.rows.forEach((row) => {
    if (row.phases_history_json?.length) {
      copsoqHistoryById[row.card_id] = {
        title: row.title,
        phases_history: row.phases_history_json,
      };
    }
  });

  return {
    version: 1,
    cardUpdatedAtById,
    detailsById,
    copsoqHistoryById,
  };
}

// Só o carimbo da fotografia, sem tocar no payload. A tela usa isto para saber
// se vale reler os ~5 MB do snapshot ao voltar de outra rota: quando o carimbo
// não mudou, a fotografia que ela já tem em memória serve.
export async function readDashboardCacheUpdatedAt(): Promise<string | null> {
  await ensureSchema();
  const result = await getPool().query<{ updated_at: Date }>(
    `
      select updated_at
      from dashboard_cache
      where cache_key = $1
      limit 1
    `,
    [CACHE_KEY],
  );
  const row = result.rows[0];
  return row ? row.updated_at.toISOString() : null;
}

// Retorna a última fotografia consolidada, incluindo o horário exibido no header.
// O syncState é grande e só é necessário para o cron incremental.
export async function readDashboardCache({
  includeSyncState = false,
}: {
  includeSyncState?: boolean;
} = {}): Promise<PersistedDashboardCache | null> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    const result = await client.query<{ payload: DashboardCachePayload; updated_at: Date }>(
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
    if (!(await hasConcreteSnapshot(client)) && row.payload.rows.length > 0) {
      await client.query("begin");
      try {
        await persistConcreteTables(client, row.payload);
        const cachePayload = await buildPayloadFromConcreteTables(client);
        await client.query(
          `
            update dashboard_cache
            set payload = $2::jsonb
            where cache_key = $1
          `,
          [CACHE_KEY, JSON.stringify(cachePayload)],
        );
        row.payload = cachePayload;
        await client.query("commit");
      } catch (error) {
        await client.query("rollback").catch(() => null);
        throw error;
      }
    }
    const { syncState: _storedSyncState, ...payload } = row.payload;

    return {
      ...payload,
      ...(includeSyncState ? { syncState: await readSyncState(client) } : {}),
      updatedAt: row.updated_at.toISOString(),
    };
  } finally {
    client.release();
  }
}

// Sobrescreve as tabelas concretas e depois publica a fotografia key-value derivada delas.
export async function writeDashboardCache(payload: DashboardCachePayload) {
  await ensureSchema();
  console.log(
    `[dashboard-cache] saving rows=${payload.rows.length} pesquisa=${payload.pesquisaSnapshot?.items.length ?? 0} syncState=${payload.syncState ? "yes" : "no"}`,
  );
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await persistConcreteTables(client, payload);
    const cachePayload = await buildPayloadFromConcreteTables(client);
    await client.query(
      `
        insert into dashboard_cache (cache_key, payload, updated_at)
        values ($1, $2::jsonb, now())
        on conflict (cache_key)
        do update set payload = excluded.payload, updated_at = now()
      `,
      [CACHE_KEY, JSON.stringify(cachePayload)],
    );
    await client.query("commit");
    console.log("[dashboard-cache] saved from concrete tables");
  } catch (error) {
    await client.query("rollback").catch(() => null);
    throw error;
  } finally {
    client.release();
  }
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

  console.log(`[dashboard-cache] refresh-lock claimed=${(result.rowCount ?? 0) > 0}`);
  return (result.rowCount ?? 0) > 0;
}
