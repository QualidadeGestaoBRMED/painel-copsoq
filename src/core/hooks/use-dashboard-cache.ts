"use client";

import { useCallback } from "react";

import type { DashboardRow } from "@/src/types/dashboard";

const DEFAULT_CACHE_KEY = "nr1-dashboard-cache-v5";
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;

export type PesquisaSnapshot = {
  status: "ready" | "degraded";
  items: Array<{
    id: string;
    parentIds: string[];
    isAtiva: boolean;
    tipo: "AEP" | "AET" | "PSICOSSOCIAL";
    faseAtual: string | null;
    quorumAtingido: boolean | null;
    empresa: string | null;
    tier: string | null;
    squad: string | null;
    grupoEmpresa: string | null;
    responsavelElaboracao: string | null;
    gestorConta: string | null;
  }>;
};

type DashboardTotals = { scanned: number; filtered: number; detailed: number };

type DashboardCachePayload = {
  savedAt: number;
  rows: DashboardRow[];
  totals: DashboardTotals;
  pesquisaSnapshot: PesquisaSnapshot | null;
};

type FreshDashboardCache = DashboardCachePayload & { ageLabel: string };

function formatCacheAge(savedAt: number) {
  const minutes = Math.max(1, Math.floor((Date.now() - savedAt) / (1000 * 60)));
  return `${minutes} min`;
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
