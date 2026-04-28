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
  healthCheck,
} from "@/src/core/repositories/pipefy.repository";
import { buildDashboardRow, normalize, normalizeText, toBoolLike } from "@/src/core/services/pipefy-row.service";
import { parseFields } from "@/src/core/utils/field.utils";
import type { DashboardRow } from "@/src/types/dashboard";

type SyncTotals = { scanned: number; filtered: number; detailed: number };

type SyncDashboardParams = {
  onConnection: (status: "connected" | "degraded" | "error", message: string) => void;
  onTotals: (totals: SyncTotals) => void;
  onRow: (row: DashboardRow) => void;
  onCardError: (cardId: string, message: string) => void;
  onPesquisaSnapshot?: (snapshot: {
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
  }) => void;
  shouldStop?: () => boolean;
};

function inferRoadmapTipoDemanda(card: { title: string; fields?: Array<{ field: { id: string }; report_value: string | null }> }) {
  const map = parseFields(card.fields || []);
  const tipoCandidates = [
    ...FIELD_IDS.tipoDemanda.map((id) => map[id]).filter((value): value is string => Boolean(value)),
    map.etiqueta_de_servi_o,
    map.etiqueta_de_checklist,
    card.title,
  ]
    .filter((value): value is string => Boolean(value && value.trim()))
    .map((value) => normalizeText(value))
    .join(" | ");

  if (/(^|\W)aep($|\W)/.test(tipoCandidates)) return "AEP" as const;
  if (/(^|\W)aet($|\W)|(^|\W)ats($|\W)/.test(tipoCandidates)) return "AET" as const;
  if (
    tipoCandidates.includes("mapeamento") ||
    tipoCandidates.includes("psicossocial") ||
    tipoCandidates.includes("copsoq")
  ) {
    return "PSICOSSOCIAL" as const;
  }
  return "AEP" as const;
}

function inferCopsoqTipoDemanda(card: { title: string; fields?: Array<{ report_value: string | null }> }) {
  const source = normalizeText(
    [
      card.title,
      ...(card.fields ?? []).map((item) => String(item.report_value ?? "")),
    ].join(" | "),
  );
  if (source.includes("mapeamento") || source.includes("psic") || source.includes("copsoq")) return "PSICOSSOCIAL" as const;
  if (source.includes("aet") || source.includes("ats")) return "AET" as const;
  return "AEP" as const;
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

  const parentTipoById = new Map<string, "AEP" | "AET" | "PSICOSSOCIAL">(
    nr1Cards.map((card) => [card.id, inferRoadmapTipoDemanda(card)]),
  );
  const parentMetaById = new Map<string, ReturnType<typeof extractFilterMeta>>(
    nr1Cards.map((card) => [card.id, extractFilterMeta(card)]),
  );

  const copsoqByParentId = new Map<string, Awaited<ReturnType<typeof fetchCopsoqCards>>[number]>();
  try {
    const pesquisaCards = await pesquisaCardsPromise;
    pesquisaCards.forEach((card) => {
      const parentIds = (card.parent_relations?.cards ?? []).map((parent) => parent.id);
      parentIds.forEach((parentId) => {
        const current = copsoqByParentId.get(parentId);
        if (!current || (isCopsoqAtiva(card.current_phase?.name ?? null) && !isCopsoqAtiva(current.current_phase?.name ?? null))) {
          copsoqByParentId.set(parentId, card);
        }
      });
    });

    if (params.onPesquisaSnapshot) {
      const items = pesquisaCards.map((card) => {
        const parentIds = (card.parent_relations?.cards ?? []).map((parent) => parent.id);
        const linkedParentId = parentIds.find((id) => parentTipoById.has(id));
        const tipo = linkedParentId ? (parentTipoById.get(linkedParentId) ?? "AEP") : inferCopsoqTipoDemanda(card);
        const childMap = parseFields(card.fields ?? []);
        const childMeta = extractFilterMeta(card);
        const parentMeta = linkedParentId ? parentMetaById.get(linkedParentId) : null;
        const quorumRaw = (FIELD_IDS.quorum as readonly string[])
          .map((id) => childMap[id])
          .find((value): value is string => Boolean(value && value.trim()));

        return {
          id: card.id,
          parentIds,
          isAtiva: isCopsoqAtiva(card.current_phase?.name ?? null),
          tipo,
          faseAtual: card.current_phase?.name ?? null,
          quorumAtingido: toBoolLike(quorumRaw ?? null),
          empresa: parentMeta?.empresa ?? childMeta.empresa,
          tier: parentMeta?.tier ?? childMeta.tier,
          squad: parentMeta?.squad ?? childMeta.squad,
          grupoEmpresa: parentMeta?.grupoEmpresa ?? childMeta.grupoEmpresa,
          responsavelElaboracao: parentMeta?.responsavelElaboracao ?? childMeta.responsavelElaboracao,
          gestorConta: parentMeta?.gestorConta ?? childMeta.gestorConta,
        };
      });
      params.onPesquisaSnapshot({ status: "ready", items });
    }
  } catch {
    if (params.onPesquisaSnapshot) {
      params.onPesquisaSnapshot({ status: "degraded", items: [] });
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
