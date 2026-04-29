import { COPSOQ_PIPE_ID, DOC_TYPE_FIELD, DOC_TYPE_VALUE, PHASE_IDS } from "@/src/core/constants/pipefy.constants";
import {
  fetchAllCardsByPhase,
  fetchCardDetails,
  fetchCardHistory,
  fetchCopsoqCards,
  healthCheck,
} from "@/src/core/repositories/pipefy.repository";
import { buildNr1CaseGraph } from "@/src/core/services/nr1-case-graph.service";
import { buildPesquisaSnapshot } from "@/src/core/services/pesquisa-snapshot.service";
import { buildDashboardRow, normalize } from "@/src/core/services/pipefy-row.service";
import { parseFields } from "@/src/core/utils/field.utils";
import type { CardDetails, CardNode, ChildCard, DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";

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

function isRoadmapNr1Card(card: CardNode | CardDetails | null | undefined) {
  const map = parseFields(card?.fields ?? []);
  return normalize(map[DOC_TYPE_FIELD]) === DOC_TYPE_VALUE;
}

function toCardNode(details: CardDetails): CardNode {
  return {
    id: details.id,
    title: details.title,
    fields: details.fields,
  };
}

function childToCardNode(child: ChildCard, parentId: string): CardNode {
  return {
    id: child.id,
    title: child.title,
    pipe: child.pipe,
    current_phase: child.current_phase,
    fields: child.fields,
    parent_relations: child.parent_relations?.cards?.length ? child.parent_relations : { cards: [{ id: parentId }] },
  };
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, mapper: (item: T) => Promise<R>) {
  const results: R[] = [];
  let pointer = 0;

  async function worker() {
    while (pointer < items.length) {
      const index = pointer;
      pointer += 1;
      results[index] = await mapper(items[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

async function fetchDetailsForCards(cards: CardNode[]) {
  const detailsById = new Map<string, CardDetails>();
  const errors: Array<{ cardId: string; message: string }> = [];
  await mapWithConcurrency(cards, 4, async (card) => {
    try {
      const details = await fetchCardDetails(card.id);
      if (details) detailsById.set(card.id, details);
      return details;
    } catch (error) {
      errors.push({
        cardId: card.id,
        message: error instanceof Error ? error.message : "Falha ao carregar detalhes do card.",
      });
      return null;
    }
  });
  return { detailsById, errors };
}

function appendUniqueCard(cardsById: Map<string, CardNode>, card: CardNode) {
  if (!cardsById.has(card.id)) cardsById.set(card.id, card);
}

function appendOrMergeRelatedCard(cardsById: Map<string, CardNode>, card: CardNode) {
  const current = cardsById.get(card.id);
  if (!current) {
    cardsById.set(card.id, card);
    return;
  }

  const currentParentIds = new Set((current.parent_relations?.cards ?? []).map((parent) => parent.id));
  const nextParents = card.parent_relations?.cards ?? [];
  const mergedParents = [...(current.parent_relations?.cards ?? [])];
  nextParents.forEach((parent) => {
    if (currentParentIds.has(parent.id)) return;
    mergedParents.push(parent);
  });

  cardsById.set(card.id, {
    ...current,
    ...card,
    fields: card.fields.length ? card.fields : current.fields,
    parent_relations: mergedParents.length ? { cards: mergedParents } : current.parent_relations,
  });
}

function addExecutionChildrenFromDetails(cards: CardNode[], detailsById: Map<string, CardDetails>) {
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  detailsById.forEach((details) => {
    (details.child_relations?.cards ?? [])
      .filter((child) => String(child.pipe?.id ?? "") !== COPSOQ_PIPE_ID)
      .forEach((child) => appendUniqueCard(cardsById, childToCardNode(child, details.id)));
  });
  return Array.from(cardsById.values());
}

function addCopsoqChildrenFromDetails(copsoqCards: CardNode[], detailsById: Map<string, CardDetails>) {
  const cardsById = new Map(copsoqCards.map((card) => [card.id, card]));
  detailsById.forEach((details) => {
    (details.child_relations?.cards ?? [])
      .filter((child) => String(child.pipe?.id ?? "") === COPSOQ_PIPE_ID)
      .forEach((child) => appendOrMergeRelatedCard(cardsById, childToCardNode(child, details.id)));
  });
  return Array.from(cardsById.values());
}

async function hydrateMissingDetails(cards: CardNode[], detailsById: Map<string, CardDetails>) {
  const missing = cards.filter((card) => !detailsById.has(card.id));
  if (!missing.length) return [];
  const detailsFetch = await fetchDetailsForCards(missing);
  detailsFetch.detailsById.forEach((details, id) => detailsById.set(id, details));
  return detailsFetch.errors;
}

async function fetchMissingRootCards(cards: CardNode[], detailsById: Map<string, CardDetails>) {
  const knownIds = new Set(cards.map((card) => card.id));
  const missingRootIds = Array.from(
    new Set(
      cards
        .flatMap((card) => card.parent_relations?.cards ?? [])
        .map((parent) => parent.id)
        .filter((id) => id && !knownIds.has(id)),
    ),
  );

  const rootCards: CardNode[] = [];

  await Promise.all(
    missingRootIds.map(async (id) => {
      const details = detailsById.get(id) ?? (await fetchCardDetails(id).catch(() => null));
      if (!details || !isRoadmapNr1Card(details)) return;
      detailsById.set(id, details);
      rootCards.push(toCardNode(details));
    }),
  );

  return {
    rootCards,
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
  const discoveredNr1Cards = scannedCards.filter(isRoadmapNr1Card);
  const detailsFetch = await fetchDetailsForCards(discoveredNr1Cards);
  const detailsById = detailsFetch.detailsById;
  detailsFetch.errors.forEach(({ cardId, message }) => onCardError(cardId, message));
  const nr1CardsWithExecutionChildren = addExecutionChildrenFromDetails(discoveredNr1Cards, detailsById);
  const childDetailsErrors = await hydrateMissingDetails(nr1CardsWithExecutionChildren, detailsById);
  childDetailsErrors.forEach(({ cardId, message }) => onCardError(cardId, message));
  const missingRoots = await fetchMissingRootCards(nr1CardsWithExecutionChildren, detailsById);
  const nr1Cards = addExecutionChildrenFromDetails(
    [...nr1CardsWithExecutionChildren, ...missingRoots.rootCards],
    detailsById,
  );

  const pesquisaCards = addCopsoqChildrenFromDetails(await pesquisaCardsPromise, detailsById);
  const graph = buildNr1CaseGraph({ roadmapCards: nr1Cards, copsoqCards: pesquisaCards });
  const demandsToSync = graph.cases.flatMap((nr1Case) =>
    nr1Case.demands.map((demand) => ({
      rootCard: nr1Case.rootCard,
      demand,
    })),
  );

  onTotals({ scanned: scannedCards.length, filtered: demandsToSync.length, detailed: 0 });

  if (params.onPesquisaSnapshot) {
    try {
      const snapshot = await buildPesquisaSnapshot({ graph, fetchHistory: fetchCardHistory });
      params.onPesquisaSnapshot(snapshot);
    } catch {
      params.onPesquisaSnapshot({ status: "degraded", items: [], tmLaudoCopsoqDias: null });
    }
  }

  let detailedCount = 0;
  const concurrency = 4;
  let pointer = 0;

  async function getDetails(cardId: string) {
    const cached = detailsById.get(cardId);
    if (cached) return cached;
    const details = await fetchCardDetails(cardId);
    if (details) detailsById.set(cardId, details);
    return details;
  }

  async function worker() {
    while (pointer < demandsToSync.length) {
      if (shouldStop?.()) return;
      const current = demandsToSync[pointer];
      pointer += 1;

      try {
        const [executionDetails, rootDetails] = await Promise.all([
          getDetails(current.demand.executionCard.id),
          current.rootCard.id === current.demand.executionCard.id ? Promise.resolve(null) : getDetails(current.rootCard.id),
        ]);
        if (shouldStop?.()) return;

        const row = buildDashboardRow(current.demand.executionCard, executionDetails, {
          rootCard: current.rootCard,
          rootDetails,
          linkedCopsoqCards: current.demand.relatedCopsoqCards,
          relationSource: current.demand.relationSource,
        });

        onRow(row);
        detailedCount += 1;
        onTotals({ scanned: scannedCards.length, filtered: demandsToSync.length, detailed: detailedCount });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Erro temporário ao carregar o card. Tente novamente em instantes.";
        onCardError(current.demand.executionCard.id, message);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, demandsToSync.length) }, () => worker()));
  if (shouldStop?.()) return;
  onConnection("connected", "Atualização concluída");
}
