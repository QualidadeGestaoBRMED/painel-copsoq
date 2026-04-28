import {
  COPSOQ_ACTIVE_PHASE_HINTS,
  DOC_TYPE_FIELD,
  DOC_TYPE_VALUE,
  FIELD_IDS,
  PHASE_IDS,
} from "@/src/core/constants/pipefy.constants";
import {
  fetchCopsoqCards,
  fetchAllCardsByPhase,
  fetchCardDetails,
  fetchCardHistory,
  healthCheck,
} from "@/src/core/repositories/pipefy.repository";
import {
  inferCopsoqTipoDemanda,
  inferRoadmapTipoDemanda,
} from "@/src/core/services/demand-classification.service";
import { buildDashboardRow, normalize, normalizeText, toBoolLike } from "@/src/core/services/pipefy-row.service";
import { parseFields } from "@/src/core/utils/field.utils";
import type { DashboardRow, FlowDemandType, PesquisaSnapshotItem, PesquisaTipo } from "@/src/types/dashboard";

type SyncTotals = { scanned: number; filtered: number; detailed: number };

type SyncDashboardParams = {
  onConnection: (status: "connected" | "degraded" | "error", message: string) => void;
  onTotals: (totals: SyncTotals) => void;
  onRow: (row: DashboardRow) => void;
  onCardError: (cardId: string, message: string) => void;
  onPesquisaSnapshot?: (snapshot: {
    status: "ready" | "degraded";
    items: PesquisaSnapshotItem[];
    tmLaudoCopsoqDias: number | null;
  }) => void;
  shouldStop?: () => boolean;
};

function avgNumbers(values: Array<number | null | undefined>) {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!valid.length) return null;
  return Math.round(valid.reduce((acc, value) => acc + value, 0) / valid.length);
}

function diffBusinessDays(startValue: string | null | undefined, endValue: string | null | undefined) {
  if (!startValue || !endValue) return null;
  const startDate = new Date(startValue);
  const endDate = new Date(endValue);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
  if (endDate.getTime() <= startDate.getTime()) return 0;

  const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  let days = 0;
  const cursor = new Date(start);
  cursor.setDate(cursor.getDate() + 1);
  while (cursor.getTime() <= end.getTime()) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) days += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function isCopsoqAtiva(faseAtual: string | null) {
  const normalizePhaseText = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const normalizedPhaseName = normalizePhaseText(String(faseAtual ?? ""));
  return COPSOQ_ACTIVE_PHASE_HINTS.map((hint) => normalizePhaseText(hint)).some((hint) =>
    normalizedPhaseName.includes(hint),
  );
}

function isCopsoqEmAndamento(faseAtual: string | null) {
  const normalizedPhaseName = normalizeText(faseAtual).replace(/[^a-z0-9]/g, "");
  return ["empesquisa", "checklist", "avaliacao", "laudo"].some((hint) => normalizedPhaseName.includes(hint));
}

function toPesquisaTipo(tipo: FlowDemandType | null | undefined): PesquisaTipo | null {
  if (tipo === "AEP" || tipo === "AET") return tipo;
  if (tipo === "MAPEAMENTO PSIC.") return "PSICOSSOCIAL";
  return null;
}

function pickValueFromIds(map: Record<string, string | null>, ids: readonly string[]): string | null {
  for (const id of ids) {
    const value = map[id];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

function pickValueFromLabelHints(
  fields: Array<{ field: { id: string; label?: string | null }; report_value: string | null }>,
  labelHints: string[],
): string | null {
  for (const item of fields) {
    const label = normalizeText(item.field?.label ?? "");
    const value = String(item.report_value ?? "").trim();
    if (!label || !value) continue;
    if (labelHints.some((hint) => label.includes(normalizeText(hint)))) return value;
  }
  return null;
}

function extractFilterMeta(
  card: { title: string; fields?: Array<{ field: { id: string; label?: string | null }; report_value: string | null }> },
): {
  empresa: string | null;
  tier: string | null;
  squad: string | null;
  grupoEmpresa: string | null;
  responsavelElaboracao: string | null;
  gestorConta: string | null;
} {
  const fields = card.fields || [];
  const map = parseFields(fields);
  const tier =
    pickValueFromIds(map, FIELD_IDS.tier) ??
    pickValueFromLabelHints(fields, ["tier", "nível de tier", "nivel de tier"]);
  const squad =
    pickValueFromIds(map, FIELD_IDS.squad) ??
    pickValueFromLabelHints(fields, ["squad", "equipe", "time"]);
  const grupoEmpresa =
    pickValueFromIds(map, FIELD_IDS.grupoEmpresa) ??
    pickValueFromLabelHints(fields, ["grupo empresa", "grupo", "holding"]);
  const responsavelElaboracao =
    pickValueFromIds(map, FIELD_IDS.responsavelElaboracao) ??
    pickValueFromLabelHints(fields, ["responsável", "responsavel", "elaboração", "elaboracao", "executor"]);
  const gestorConta =
    pickValueFromIds(map, FIELD_IDS.gestorConta) ??
    pickValueFromLabelHints(fields, ["gestor", "account manager", "conta"]);
  const empresa =
    card.title?.trim() ||
    pickValueFromLabelHints(fields, ["empresa", "cliente", "razão social", "razao social"]) ||
    null;

  return {
    empresa,
    tier,
    squad,
    grupoEmpresa,
    responsavelElaboracao,
    gestorConta,
  };
}

export async function syncDashboardUseCase(params: SyncDashboardParams) {
  const { onConnection, onTotals, onRow, onCardError, shouldStop } = params;

  onConnection("degraded", "Conectando ao Pipefy...");
  await healthCheck();
  if (shouldStop?.()) return;
  onConnection("connected", "API Pipefy conectada");

  const phaseBatches = await Promise.all(PHASE_IDS.map((id) => fetchAllCardsByPhase(id)));
  const pesquisaCardsPromise = fetchCopsoqCards();
  if (shouldStop?.()) return;

  const scannedCards = phaseBatches.flat();
  const nr1Cards = scannedCards.filter((card) => {
    const map = parseFields(card.fields || []);
    return normalize(map[DOC_TYPE_FIELD]) === DOC_TYPE_VALUE;
  });
  onTotals({ scanned: scannedCards.length, filtered: nr1Cards.length, detailed: 0 });

  const parentTipoById = new Map<string, PesquisaTipo | null>(
    nr1Cards.map((card) => [card.id, toPesquisaTipo(inferRoadmapTipoDemanda(card))]),
  );
  const parentMetaById = new Map<string, ReturnType<typeof extractFilterMeta>>(
    nr1Cards.map((card) => [card.id, extractFilterMeta(card)]),
  );

  const copsoqByParentId = new Map<string, Awaited<ReturnType<typeof fetchCopsoqCards>>[number]>();
  const parentIdsByGroup = new Map<string, string[]>();
  nr1Cards.forEach((card) => {
    const meta = extractFilterMeta(card);
    const keys = [
      `${normalizeText(meta.grupoEmpresa)}|${normalizeText(meta.empresa)}`,
      `${normalizeText(meta.empresa)}|${normalizeText(meta.squad)}`,
      `${normalizeText(meta.empresa)}|${normalizeText(meta.tier)}`,
    ];
    keys.forEach((key) => {
      if (!key || key === "|") return;
      const current = parentIdsByGroup.get(key) ?? [];
      current.push(card.id);
      parentIdsByGroup.set(key, current);
    });
  });

  const copsoqTmValues: Array<number | null> = [];
  try {
    const pesquisaCards = await pesquisaCardsPromise;
    pesquisaCards.forEach((card) => {
      const explicitParentIds = (card.parent_relations?.cards ?? []).map((parent) => parent.id);
      const childMeta = extractFilterMeta(card);
      const inferredKeyCandidates = [
        `${normalizeText(childMeta.grupoEmpresa)}|${normalizeText(childMeta.empresa)}`,
        `${normalizeText(childMeta.empresa)}|${normalizeText(childMeta.squad)}`,
        `${normalizeText(childMeta.empresa)}|${normalizeText(childMeta.tier)}`,
      ];
      const inferredParentIds = inferredKeyCandidates.flatMap((key) => parentIdsByGroup.get(key) ?? []);
      const parentIds = Array.from(new Set([...explicitParentIds, ...inferredParentIds]));
      parentIds.forEach((parentId) => {
        const current = copsoqByParentId.get(parentId);
        if (!current || (isCopsoqAtiva(card.current_phase?.name ?? null) && !isCopsoqAtiva(current.current_phase?.name ?? null))) {
          copsoqByParentId.set(parentId, card);
        }
      });
    });

    if (params.onPesquisaSnapshot) {
      const items = await Promise.all(
        pesquisaCards.map(async (card) => {
          const explicitParentIds = (card.parent_relations?.cards ?? []).map((parent) => parent.id);
          const childMeta = extractFilterMeta(card);
          const inferredKeyCandidates = [
            `${normalizeText(childMeta.grupoEmpresa)}|${normalizeText(childMeta.empresa)}`,
            `${normalizeText(childMeta.empresa)}|${normalizeText(childMeta.squad)}`,
            `${normalizeText(childMeta.empresa)}|${normalizeText(childMeta.tier)}`,
          ];
          const inferredParentIds = inferredKeyCandidates.flatMap((key) => parentIdsByGroup.get(key) ?? []);
          const parentIds = Array.from(new Set([...explicitParentIds, ...inferredParentIds]));

          const history = await fetchCardHistory(card.id).catch(() => null);
          const sortedPhases = [...(history?.phases_history ?? [])]
            .filter((phase) => phase.firstTimeIn)
            .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime());
          const laudoStart = sortedPhases.find((phase) => normalizeText(phase.phase?.name).includes("laudo"))?.firstTimeIn;
          const finalStart = sortedPhases.find((phase) => normalizeText(phase.phase?.name).includes("finalizado"))?.firstTimeIn;
          const tmLaudoCopsoqDias = laudoStart ? diffBusinessDays(laudoStart, finalStart ?? new Date().toISOString()) : null;
          if (tmLaudoCopsoqDias !== null) copsoqTmValues.push(tmLaudoCopsoqDias);

        const linkedParentId = parentIds.find((id) => parentTipoById.has(id));
        const parentTipo = linkedParentId ? parentTipoById.get(linkedParentId) : null;
        const tipo = inferCopsoqTipoDemanda(card, parentTipo ?? "AEP");
        const childMap = parseFields(card.fields ?? []);
        const parentMeta = linkedParentId ? parentMetaById.get(linkedParentId) : null;
        const quorumRaw = (FIELD_IDS.quorum as readonly string[])
          .map((id) => childMap[id])
          .find((value): value is string => Boolean(value && value.trim()));

        return {
          id: card.id,
          parentIds,
          isAtiva: isCopsoqAtiva(card.current_phase?.name ?? null),
          isColetaAtiva: isCopsoqAtiva(card.current_phase?.name ?? null),
          isEmAndamento: isCopsoqEmAndamento(card.current_phase?.name ?? null),
          tipo,
          faseAtual: card.current_phase?.name ?? null,
          quorumAtingido: toBoolLike(quorumRaw ?? null),
          empresa: parentMeta?.empresa ?? childMeta.empresa,
          tier: parentMeta?.tier ?? childMeta.tier,
          squad: parentMeta?.squad ?? childMeta.squad,
          grupoEmpresa: parentMeta?.grupoEmpresa ?? childMeta.grupoEmpresa,
          responsavelElaboracao: parentMeta?.responsavelElaboracao ?? childMeta.responsavelElaboracao,
          gestorConta: parentMeta?.gestorConta ?? childMeta.gestorConta,
          linkedParentId: linkedParentId ?? null,
          tmLaudoCopsoqDias,
          phasesHistory: history?.phases_history ?? [],
        };
      }),
      );
      params.onPesquisaSnapshot({ status: "ready", items, tmLaudoCopsoqDias: avgNumbers(copsoqTmValues) });
    }
  } catch {
    if (params.onPesquisaSnapshot) {
      params.onPesquisaSnapshot({ status: "degraded", items: [], tmLaudoCopsoqDias: null });
    }
  }

  let detailedCount = 0;
  const concurrency = 4;
  let pointer = 0;

  async function worker() {
    while (pointer < nr1Cards.length) {
      if (shouldStop?.()) return;
      const current = nr1Cards[pointer];
      pointer += 1;
      try {
        const details = await fetchCardDetails(current.id);
        if (shouldStop?.()) return;
        const row = buildDashboardRow(current, details, copsoqByParentId.get(current.id));
        onRow(row);
        detailedCount += 1;
        onTotals({ scanned: scannedCards.length, filtered: nr1Cards.length, detailed: detailedCount });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Erro temporário ao carregar o card. Tente novamente em instantes.";
        onCardError(current.id, message);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, nr1Cards.length) }, () => worker()));
  if (shouldStop?.()) return;
  onConnection("connected", "Atualização concluída");
}
