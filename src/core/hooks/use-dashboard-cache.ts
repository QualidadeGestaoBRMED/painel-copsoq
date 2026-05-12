"use client";

import { useCallback } from "react";

import type { DashboardRow, DashboardSyncState, PesquisaSnapshotPayload } from "@/src/types/dashboard";

const DEFAULT_CACHE_KEY = "nr1-dashboard-cache-v13";
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
// Prefixo usado para encontrar todas as versões do cache local no logout
// (mesmo as antigas que ainda não foram limpas pelo bump de versão).
const CACHE_KEY_PREFIX = "nr1-dashboard-cache";

// Limpa qualquer dashboard cache local — chamada no logout para evitar que dados
// (empresas, gestores, datas) sigam acessíveis em uma sessão Google ainda ativa
// na mesma máquina/usuário.
export function clearDashboardLocalCache() {
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(CACHE_KEY_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // localStorage pode estar bloqueado (private mode); ignora.
  }
}

export type PesquisaSnapshot = PesquisaSnapshotPayload;

type DashboardTotals = { scanned: number; filtered: number; detailed: number };

type DashboardCachePayload = {
  savedAt: number;
  rows: DashboardRow[];
  totals: DashboardTotals;
  pesquisaSnapshot: PesquisaSnapshot | null;
  syncState?: DashboardSyncState | null;
};

type FreshDashboardCache = DashboardCachePayload & { ageLabel: string };

function formatCacheAge(savedAt: number) {
  const minutes = Math.max(1, Math.floor((Date.now() - savedAt) / (1000 * 60)));
  return `${minutes} min`;
}

function isCurrentCacheShape(payload: DashboardCachePayload) {
  return payload.rows.every(
    (row) =>
      Array.isArray(row.serviceDemandTypes) &&
      typeof row.servicePackageLabel === "string" &&
      typeof row.servicePackageSource === "string" &&
      typeof row.rootCardId === "string" &&
      typeof row.executionCardId === "string" &&
      Array.isArray(row.relatedCopsoqCardIds) &&
      typeof row.relationSource === "string",
  );
}

export function useDashboardCache({
  cacheKey = DEFAULT_CACHE_KEY,
  ttlMs = DEFAULT_CACHE_TTL_MS,
}: {
  cacheKey?: string;
  ttlMs?: number;
} = {}) {
  const readCache = useCallback((): DashboardCachePayload | null => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DashboardCachePayload;
      if (!Array.isArray(parsed?.rows)) return null;
      if (typeof parsed?.savedAt !== "number") return null;
      if (!isCurrentCacheShape(parsed)) {
        window.localStorage.removeItem(cacheKey);
        return null;
      }
      return parsed;
    } catch {
      window.localStorage.removeItem(cacheKey);
      return null;
    }
  }, [cacheKey]);

  const getFreshCache = useCallback((): FreshDashboardCache | null => {
    const cached = readCache();
    if (!cached) return null;
    if (Date.now() - cached.savedAt > ttlMs) return null;
    return {
      ...cached,
      ageLabel: formatCacheAge(cached.savedAt),
    };
  }, [readCache, ttlMs]);

  const saveCache = useCallback(
    (payload: Omit<DashboardCachePayload, "savedAt">) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(
          cacheKey,
          JSON.stringify({
            ...payload,
            savedAt: Date.now(),
          } satisfies DashboardCachePayload),
        );
      } catch {
        // noop: browsers may block storage in private contexts
      }
    },
    [cacheKey],
  );

  return {
    getFreshCache,
    saveCache,
  };
}
