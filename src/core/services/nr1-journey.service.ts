import { normalizeText } from "@/src/core/utils/normalize";
import type { DashboardRow } from "@/src/types/dashboard";

// Recorte de "jornada NR-01" compartilhado entre o painel interno e o painel do
// cliente: as duas telas precisam enxergar as mesmas jornadas, uma por card raiz.

const normalizedTags = (row: DashboardRow) =>
  (row.etiqueta ?? "").split(/[;,|]/).map((tag) => normalizeText(tag));

const isNr1RootTag = (row: DashboardRow) => normalizedTags(row).some((tag) => tag === "nr1");

export const isNr1JourneyTag = (row: DashboardRow) =>
  normalizedTags(row).some((tag) => tag === "nr1" || tag.startsWith("nr1 "));

export function normalizeCompanyDisplayName(value: string) {
  return value.replace(/\s+\(([^()]+)\)\s+\(\1\)\s*$/i, " ($1)").trim();
}

function tableRepresentativeScore(row: DashboardRow) {
  const normalizedPhase = normalizeText(row.faseAtual);
  const isRelationOnlyPhase = normalizedPhase === "start form" || normalizedPhase === "ativo";
  let score = 0;

  if (row.id === row.rootCardId) score += 1000;
  if (isNr1RootTag(row)) score += 200;
  if (row.tipoDemanda !== "OUTROS") score += 60;
  if (row.relatedCopsoqCardIds.length > 0) score += 30;
  if (!isRelationOnlyPhase) score += 20;

  return score;
}

// Uma linha por jornada: entre as linhas do mesmo card raiz, fica a que melhor representa a jornada.
export function uniqueRowsByRootCard(rows: DashboardRow[]) {
  const rowsByRootCard = new Map<string, DashboardRow>();
  rows.forEach((row) => {
    const key = row.rootCardId || row.id;
    const current = rowsByRootCard.get(key);
    if (!current || tableRepresentativeScore(row) > tableRepresentativeScore(current)) {
      rowsByRootCard.set(key, row);
    }
  });
  return Array.from(rowsByRootCard.values());
}
