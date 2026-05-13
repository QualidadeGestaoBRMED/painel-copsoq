"use client";

import { useMemo } from "react";

import type { DashboardRow } from "@/src/types/dashboard";

// Lista única e ordenada de valores não-vazios de um campo da row, prefixada
// pela opção "todos" para popular os selects de filtro do header.
function uniqueSorted(values: Array<string | null | undefined>): string[] {
  const uniq = new Set(values.filter((v): v is string => Boolean(v)));
  return ["todos", ...Array.from(uniq).sort((a, b) => a.localeCompare(b))];
}

export function useFilterOptions(rows: DashboardRow[]) {
  const squads = useMemo(() => uniqueSorted(rows.map((r) => r.squad)), [rows]);
  const tiers = useMemo(() => uniqueSorted(rows.map((r) => r.tier)), [rows]);
  const gruposEmpresa = useMemo(() => uniqueSorted(rows.map((r) => r.grupoEmpresa)), [rows]);
  const responsaveis = useMemo(() => uniqueSorted(rows.map((r) => r.responsavelElaboracao)), [rows]);
  const gestores = useMemo(() => uniqueSorted(rows.map((r) => r.gestorConta)), [rows]);

  return { squads, tiers, gruposEmpresa, responsaveis, gestores };
}
