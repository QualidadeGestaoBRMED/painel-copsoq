import {
  COPSOQ_PIPE_ID,
  DOC_TYPE_FIELD,
  DOC_TYPE_VALUE,
  PHASE_IDS,
  ROADMAP_PIPE_IDS,
} from "@/src/core/constants/pipefy.constants";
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
import type { CardDetails, CardNode, CardRelation, ChildCard, DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";

type SyncTotals = { scanned: number; filtered: number; detailed: number };

// Contrato do orquestrador com a tela: ele emite progresso, linhas e snapshot COPSOQ.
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

function isRoadmapPipe(pipeId: string | null | undefined) {
  return ROADMAP_PIPE_IDS.some((allowedPipeId) => allowedPipeId === String(pipeId ?? ""));
}

// Identifica cards do serviço NR-01 dentro do pipe SST.
function isRoadmapNr1Card(card: CardNode | CardDetails | null | undefined) {
  const map = parseFields(card?.fields ?? []);
  return isRoadmapPipe(card?.pipe?.id) && normalize(map[DOC_TYPE_FIELD]) === DOC_TYPE_VALUE;
}

// Reaproveita um card detalhado como CardNode para entrar no grafo.
function toCardNode(details: CardDetails): CardNode {
  return {
    id: details.id,
    title: details.title,
    pipe: details.pipe,
    current_phase: details.current_phase,
    fields: details.fields,
    parent_relations: details.parent_relations,
  };
}

// O Pipefy pode devolver uma relação ou uma lista; este helper uniformiza.
function relationCards<T>(relations: CardRelation<T> | Array<CardRelation<T>> | null | undefined): T[] {
  if (!relations) return [];
  return (Array.isArray(relations) ? relations : [relations]).flatMap((relation) => relation.cards ?? []);
}

// Transforma filhos vindos da query detalhada em CardNode e garante parent_relations mínimo.
function childToCardNode(child: ChildCard, parentId: string): CardNode {
  return {
    id: child.id,
    title: child.title,
    pipe: child.pipe,
    current_phase: child.current_phase,
    fields: child.fields,
    parent_relations: relationCards(child.parent_relations).length ? child.parent_relations : { cards: [{ id: parentId }] },
  };
}

// Worker pool pequeno para controlar pressão na API do Pipefy.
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

// Busca detalhes dos cards SST, capturando erros por card sem derrubar a sincronização inteira.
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

// Mescla o mesmo COPSOQ quando ele aparece por snapshot global e por relação do card intermediário.
function appendOrMergeRelatedCard(cardsById: Map<string, CardNode>, card: CardNode) {
  const current = cardsById.get(card.id);
  if (!current) {
    cardsById.set(card.id, card);
    return;
  }

  const currentParents = relationCards(current.parent_relations);
  const currentParentIds = new Set(currentParents.map((parent) => parent.id));
  const nextParents = relationCards(card.parent_relations);
  const mergedParents = [...currentParents];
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

// Abre card pai SST e adiciona cards filhos de execução AEP/AET/RDT.
function addExecutionChildrenFromDetails(cards: CardNode[], detailsById: Map<string, CardDetails>) {
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  detailsById.forEach((details) => {
    relationCards(details.child_relations)
      .filter((child) => isRoadmapPipe(child.pipe?.id))
      .forEach((child) => appendUniqueCard(cardsById, childToCardNode(child, details.id)));
  });
  return Array.from(cardsById.values());
}

// Abre card intermediário e encontra os netos COPSOQ ligados à demanda.
function addCopsoqChildrenFromDetails(copsoqCards: CardNode[], detailsById: Map<string, CardDetails>) {
  const cardsById = new Map(copsoqCards.map((card) => [card.id, card]));
  detailsById.forEach((details) => {
    relationCards(details.child_relations)
      .filter((child) => String(child.pipe?.id ?? "") === COPSOQ_PIPE_ID)
      .forEach((child) => appendOrMergeRelatedCard(cardsById, childToCardNode(child, details.id)));

    relationCards(details.child_relations)
      .flatMap((child) => relationCards(child.child_relations).map((grandchild) => ({ child, grandchild })))
      .filter(({ grandchild }) => String(grandchild.pipe?.id ?? "") === COPSOQ_PIPE_ID)
      .forEach(({ child, grandchild }) =>
        appendOrMergeRelatedCard(cardsById, childToCardNode(grandchild, child.id)),
      );
  });
  return Array.from(cardsById.values());
}

// Garante detalhes dos filhos descobertos antes de montar o grafo.
async function hydrateMissingDetails(cards: CardNode[], detailsById: Map<string, CardDetails>) {
  const missing = cards.filter((card) => !detailsById.has(card.id));
  if (!missing.length) return [];
  const detailsFetch = await fetchDetailsForCards(missing);
  detailsFetch.detailsById.forEach((details, id) => detailsById.set(id, details));
  return detailsFetch.errors;
}

// Se o scan encontrou um filho mas não encontrou o pai, busca o pai para recuperar o serviço contratado.
async function fetchMissingRootCards(cards: CardNode[], detailsById: Map<string, CardDetails>) {
  const knownIds = new Set(cards.map((card) => card.id));
  const missingRootIds = Array.from(
    new Set(
      cards
        .flatMap((card) => relationCards(card.parent_relations))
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

// Pipeline principal: buscar Pipefy, montar grafo NR-01, gerar snapshot COPSOQ e emitir linhas.
export async function syncDashboardUseCase(params: SyncDashboardParams) {
  const { onConnection, onTotals, onRow, onCardError, shouldStop } = params;

  onConnection("degraded", "Conectando ao Pipefy...");
  await healthCheck();
  if (shouldStop?.()) return;
  onConnection("connected", "API Pipefy conectada");

  // Busca cards SST por fase e, em paralelo, o snapshot global do pipe COPSOQ.
  const phaseBatches = await Promise.all(PHASE_IDS.map((id) => fetchAllCardsByPhase(id)));
  const pesquisaCardsPromise = fetchCopsoqCards();
  if (shouldStop?.()) return;

  const scannedCards = phaseBatches.flat();
  const discoveredNr1Cards = scannedCards.filter(isRoadmapNr1Card);
  const detailsFetch = await fetchDetailsForCards(discoveredNr1Cards);
  const detailsById = detailsFetch.detailsById;
  detailsFetch.errors.forEach(({ cardId, message }) => onCardError(cardId, message));
  // Pai -> filho SST.
  const nr1CardsWithExecutionChildren = addExecutionChildrenFromDetails(discoveredNr1Cards, detailsById);
  const childDetailsErrors = await hydrateMissingDetails(nr1CardsWithExecutionChildren, detailsById);
  childDetailsErrors.forEach(({ cardId, message }) => onCardError(cardId, message));
  const missingRoots = await fetchMissingRootCards(nr1CardsWithExecutionChildren, detailsById);
  const nr1Cards = addExecutionChildrenFromDetails(
    [...nr1CardsWithExecutionChildren, ...missingRoots.rootCards],
    detailsById,
  );

  // Filho SST -> neto COPSOQ.
  const pesquisaCards = addCopsoqChildrenFromDetails(await pesquisaCardsPromise, detailsById);
  const graph = buildNr1CaseGraph({ roadmapCards: nr1Cards, copsoqCards: pesquisaCards });
  const demandsToSync = graph.cases.flatMap((nr1Case) =>
    nr1Case.demands.map((demand) => ({
      rootCard: nr1Case.rootCard,
      demand,
    })),
  );

  onTotals({ scanned: scannedCards.length, filtered: demandsToSync.length, detailed: 0 });

  // Snapshot COPSOQ sai uma vez por sync e alimenta KPIs que são específicos do pipe de pesquisa.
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

  // Cache em memória durante o sync para não buscar o mesmo card mais de uma vez.
  async function getDetails(cardId: string) {
    const cached = detailsById.get(cardId);
    if (cached) return cached;
    const details = await fetchCardDetails(cardId);
    if (details) detailsById.set(cardId, details);
    return details;
  }

  // Cada worker transforma uma demanda do grafo em uma linha do dashboard.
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
