import { COPSOQ_ACTIVE_PHASE_HINTS, FIELD_IDS } from "@/src/core/constants/pipefy.constants";
import { inferCopsoqTipoDemanda, resolveDemandTypeFromExecutionCard } from "@/src/core/services/demand-classification.service";
import { pickFieldById, parseFieldMap } from "@/src/core/services/pipefy-field-resolver.service";
import { extractGroupName, normalizeText, toBoolLike } from "@/src/core/services/pipefy-row.service";
import type { Nr1CaseGraph } from "@/src/core/services/nr1-case-graph.service";
import type { CardNode, FlowDemandType, PesquisaSnapshotPayload, PesquisaTipo, PhaseHistory } from "@/src/types/dashboard";

type FetchHistory = (cardId: string) => Promise<{ title: string; phases_history: PhaseHistory[] } | null>;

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

function normalizePhaseText(value: string | null | undefined) {
  return normalizeText(value).replace(/[^a-z0-9]/g, "");
}

export function isCopsoqColetaAtiva(faseAtual: string | null) {
  const normalizedPhaseName = normalizePhaseText(faseAtual);
  return COPSOQ_ACTIVE_PHASE_HINTS.map((hint) => normalizePhaseText(hint)).some((hint) =>
    normalizedPhaseName.includes(hint),
  );
}

export function isCopsoqEmAndamento(faseAtual: string | null) {
  const normalizedPhaseName = normalizePhaseText(faseAtual);
  return ["empesquisa", "checklist", "avaliacao", "laudo"].some((hint) => normalizedPhaseName.includes(hint));
}

function shouldFetchHistoryForTmLaudo(faseAtual: string | null) {
  const normalizedPhaseName = normalizePhaseText(faseAtual);
  return normalizedPhaseName.includes("finalizado") || normalizedPhaseName.includes("arquivo");
}

function toPesquisaTipo(tipo: FlowDemandType | null | undefined): PesquisaTipo | null {
  if (tipo === "AEP" || tipo === "AET") return tipo;
  if (tipo === "MAPEAMENTO PSIC.") return "PSICOSSOCIAL";
  return null;
}

function extractMeta(rootCard: CardNode, executionCard: CardNode) {
  const rootFields = rootCard.fields ?? [];
  const executionFields = executionCard.fields ?? [];
  const fields = rootFields.length > 0 ? rootFields : executionFields;
  const grupoRaw = pickFieldById(fields, FIELD_IDS.grupoEmpresa);

  return {
    empresa: rootCard.title?.trim() || executionCard.title?.trim() || null,
    tier: pickFieldById(fields, FIELD_IDS.tier),
    squad: pickFieldById(fields, FIELD_IDS.squad),
    grupoEmpresa: extractGroupName(grupoRaw, rootCard.title || executionCard.title),
    responsavelElaboracao: pickFieldById(fields, FIELD_IDS.responsavelElaboracao),
    gestorConta: pickFieldById(fields, FIELD_IDS.gestorConta),
  };
}

function extractCopsoqMeta(card: CardNode) {
  const fields = card.fields ?? [];
  const grupoRaw = pickFieldById(fields, FIELD_IDS.grupoEmpresa);

  return {
    empresa: card.title?.trim() || null,
    tier: pickFieldById(fields, FIELD_IDS.tier),
    squad: pickFieldById(fields, FIELD_IDS.squad),
    grupoEmpresa: extractGroupName(grupoRaw, card.title),
    responsavelElaboracao: pickFieldById(fields, FIELD_IDS.responsavelElaboracao),
    gestorConta: pickFieldById(fields, FIELD_IDS.gestorConta),
  };
}

function linkedCopsoqContext(graph: Nr1CaseGraph) {
  const linkedByCopsoqId = new Map<string, { rootCard: CardNode; executionCard: CardNode }>();

  graph.cases.forEach((nr1Case) => {
    nr1Case.demands.forEach((demand) => {
      demand.relatedCopsoqCards.forEach((card) => {
        if (!linkedByCopsoqId.has(card.id)) {
          linkedByCopsoqId.set(card.id, {
            rootCard: nr1Case.rootCard,
            executionCard: demand.executionCard,
          });
        }
      });
    });
  });

  return linkedByCopsoqId;
}

async function buildCopsoqItem({
  card,
  rootCard,
  executionCard,
  fetchHistory,
}: {
  card: CardNode;
  rootCard?: CardNode;
  executionCard?: CardNode;
  fetchHistory: FetchHistory;
}) {
  const shouldFetchHistory = shouldFetchHistoryForTmLaudo(card.current_phase?.name ?? null);
  const history = shouldFetchHistory ? await fetchHistory(card.id).catch(() => null) : null;
  const sortedPhases = [...(history?.phases_history ?? [])]
    .filter((phase) => phase.firstTimeIn)
    .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime());
  const avaliacaoStart = sortedPhases.find((phase) => normalizeText(phase.phase?.name).includes("avali"))?.firstTimeIn;
  const finalStart = sortedPhases.find((phase) => normalizeText(phase.phase?.name).includes("finalizado"))?.firstTimeIn;
  const tmLaudoCopsoqDias = avaliacaoStart && finalStart ? diffBusinessDays(avaliacaoStart, finalStart) : null;
  const rawParentIds = (card.parent_relations?.cards ?? []).map((parent) => parent.id);
  const linkedIds = [rootCard?.id, executionCard?.id].filter((id): id is string => Boolean(id));
  const parentIds = Array.from(new Set([...rawParentIds, ...linkedIds]));
  const executionDemand = executionCard
    ? resolveDemandTypeFromExecutionCard({ title: executionCard.title, fields: executionCard.fields })
    : null;
  const parentTipo = toPesquisaTipo(executionDemand);
  const tipo = inferCopsoqTipoDemanda(card, parentTipo ?? "AEP");
  const childMap = parseFieldMap(card.fields ?? []);
  const quorumRaw = (FIELD_IDS.quorum as readonly string[])
    .map((id) => childMap[id])
    .find((value): value is string => Boolean(value && value.trim()));
  const meta = rootCard && executionCard ? extractMeta(rootCard, executionCard) : extractCopsoqMeta(card);

  return {
    id: card.id,
    parentIds,
    isAtiva: isCopsoqColetaAtiva(card.current_phase?.name ?? null),
    isColetaAtiva: isCopsoqColetaAtiva(card.current_phase?.name ?? null),
    isEmAndamento: isCopsoqEmAndamento(card.current_phase?.name ?? null),
    tipo,
    faseAtual: card.current_phase?.name ?? null,
    quorumAtingido: toBoolLike(quorumRaw ?? null),
    empresa: meta.empresa,
    tier: meta.tier,
    squad: meta.squad,
    grupoEmpresa: meta.grupoEmpresa,
    responsavelElaboracao: meta.responsavelElaboracao,
    gestorConta: meta.gestorConta,
    linkedParentId: executionCard?.id ?? null,
    tmLaudoCopsoqDias,
    phasesHistory: history?.phases_history ?? [],
  };
}

export async function buildPesquisaSnapshot({
  graph,
  fetchHistory,
}: {
  graph: Nr1CaseGraph;
  fetchHistory: FetchHistory;
}): Promise<PesquisaSnapshotPayload> {
  const linkedByCopsoqId = linkedCopsoqContext(graph);
  const copsoqCards = new Map<string, CardNode>();

  graph.allCopsoqCards.forEach((card) => copsoqCards.set(card.id, card));
  graph.cases.forEach((nr1Case) => {
    nr1Case.demands.forEach((demand) => {
      demand.relatedCopsoqCards.forEach((card) => copsoqCards.set(card.id, card));
    });
  });

  const items = (
    await Promise.all(
      Array.from(copsoqCards.values()).map((card) => {
        const linked = linkedByCopsoqId.get(card.id);
        return buildCopsoqItem({
          card,
          rootCard: linked?.rootCard,
          executionCard: linked?.executionCard,
          fetchHistory,
        });
      }),
    )
  ).flat();

  return {
    status: "ready",
    items,
    tmLaudoCopsoqDias: avgNumbers(items.map((item) => item.tmLaudoCopsoqDias)),
  };
}
