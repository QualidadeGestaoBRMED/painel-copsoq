import type { CardNode, CardRelation } from "@/src/types/dashboard";

// Grafo de caso NR-01:
// rootCard = card pai SST, executionCard = card filho AEP/AET/RDT, relatedCopsoqCards = pesquisas netas.
export type Nr1CaseDemand = {
  executionCard: CardNode;
  relatedCopsoqCards: CardNode[];
  relationSource: "pipefy-relation" | "legacy-diagnostic" | "none";
};

export type Nr1Case = {
  rootCard: CardNode;
  demands: Nr1CaseDemand[];
};

export type Nr1CaseGraph = {
  cases: Nr1Case[];
  allCopsoqCards: CardNode[];
  orphanCopsoqCards: CardNode[];
};

// Extrai os IDs dos pais independentemente do Pipefy devolver relação única ou lista de relações.
function parentIdsOf(card: CardNode) {
  const relations: Array<CardRelation<{ id: string }>> = !card.parent_relations
    ? []
    : Array.isArray(card.parent_relations)
      ? card.parent_relations
      : [card.parent_relations];
  return relations.flatMap((relation) => relation.cards ?? []).map((parent) => parent.id).filter(Boolean);
}

// Chave textual usada só para aproximar cards filhos ocultos do mesmo título quando a relação explícita falha.
function normalizeKey(value: string | null | undefined) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Leitura direta de campo por ID. Aqui não há fallback por label para manter a regra previsível.
function fieldValue(card: CardNode, ids: string[]) {
  for (const id of ids) {
    const found = card.fields.find((item) => item.field?.id === id);
    const value = String(found?.report_value ?? "").trim();
    if (value) return value;
  }
  return null;
}

function isYes(value: string | null) {
  return ["sim", "yes", "true", "ok"].some((token) => normalizeKey(value).includes(token));
}

// Alguns cards filhos são criados no mesmo pipe SST, mas marcados como ocultos no formulário.
function isHiddenExecutionChild(card: CardNode) {
  return isYes(fieldValue(card, ["card_filho_ocutlo", "card_filho_oculto"]));
}

function titleKey(card: CardNode) {
  return normalizeKey(card.title);
}

// Constrói a hierarquia pai -> filho -> COPSOQ usando relação Pipefy como fonte principal.
export function buildNr1CaseGraph({
  roadmapCards,
  copsoqCards,
}: {
  roadmapCards: CardNode[];
  copsoqCards: CardNode[];
}): Nr1CaseGraph {
  // Primeiro separamos cards SST conhecidos e filhos explicitamente relacionados.
  const roadmapById = new Map(roadmapCards.map((card) => [card.id, card]));
  const childCardsByRootId = new Map<string, CardNode[]>();
  const rootCandidates = new Map<string, CardNode>();

  roadmapCards.forEach((card) => {
    const explicitParentId = parentIdsOf(card).find((id) => roadmapById.has(id));
    if (!explicitParentId) {
      rootCandidates.set(card.id, card);
      return;
    }

    const children = childCardsByRootId.get(explicitParentId) ?? [];
    children.push(card);
    childCardsByRootId.set(explicitParentId, children);
    const root = roadmapById.get(explicitParentId);
    if (root) rootCandidates.set(root.id, root);
  });

  // Compatibilidade: filhos ocultos sem parent_relations podem ser agrupados pelo mesmo título do pai.
  const rootsByTitle = new Map<string, CardNode[]>();
  Array.from(rootCandidates.values())
    .filter((card) => !isHiddenExecutionChild(card))
    .forEach((card) => {
      const key = titleKey(card);
      const current = rootsByTitle.get(key) ?? [];
      current.push(card);
      rootsByTitle.set(key, current);
    });

  roadmapCards.filter(isHiddenExecutionChild).forEach((card) => {
    const explicitParentId = parentIdsOf(card).find((id) => roadmapById.has(id));
    if (explicitParentId) return;
    const root = rootsByTitle.get(titleKey(card))?.[0];
    if (!root || root.id === card.id) return;
    const children = childCardsByRootId.get(root.id) ?? [];
    if (!children.some((child) => child.id === card.id)) children.push(card);
    childCardsByRootId.set(root.id, children);
    rootCandidates.set(root.id, root);
    rootCandidates.delete(card.id);
  });

  // Depois vinculamos cada COPSOQ ao card filho SST que originou a pesquisa.
  const copsoqByDemandId = new Map<string, CardNode[]>();
  const relationSourceByDemandId = new Map<string, Nr1CaseDemand["relationSource"]>();
  const orphanCopsoqCards: CardNode[] = [];

  // Mantém a melhor origem encontrada; relação Pipefy explícita sempre ganha.
  function addCopsoqToDemand(demandId: string, card: CardNode, source: Nr1CaseDemand["relationSource"]) {
    const current = copsoqByDemandId.get(demandId) ?? [];
    if (!current.some((item) => item.id === card.id)) current.push(card);
    copsoqByDemandId.set(demandId, current);
    const previous = relationSourceByDemandId.get(demandId);
    if (previous !== "pipefy-relation") relationSourceByDemandId.set(demandId, source);
  }

  // Se o COPSOQ aponta para o card pai e só há um filho, associamos ao filho; caso contrário, usamos o ID direto.
  copsoqCards.forEach((card) => {
    const linkedDemandIds = parentIdsOf(card)
      .filter((id) => roadmapById.has(id))
      .flatMap((id) => {
        const rootChildren = childCardsByRootId.get(id) ?? [];
        return rootChildren.length === 1 ? [rootChildren[0].id] : [id];
      });
    if (!linkedDemandIds.length) {
      orphanCopsoqCards.push(card);
      return;
    }

    linkedDemandIds.forEach((demandId) => addCopsoqToDemand(demandId, card, "pipefy-relation"));
  });

  // Caso final consumido pelo restante do dashboard: uma empresa raiz com suas demandas e pesquisas.
  const cases = Array.from(rootCandidates.values()).map((rootCard) => {
    const explicitDemandCards = childCardsByRootId.get(rootCard.id) ?? [];
    const demandCards = explicitDemandCards.length > 0 ? explicitDemandCards : [rootCard];

    return {
      rootCard,
      demands: demandCards.map((executionCard) => {
        const relatedCopsoqCards = copsoqByDemandId.get(executionCard.id) ?? [];
        return {
          executionCard,
          relatedCopsoqCards,
          relationSource: relatedCopsoqCards.length > 0 ? (relationSourceByDemandId.get(executionCard.id) ?? "pipefy-relation") : "none",
        };
      }),
    };
  });

  return {
    cases,
    allCopsoqCards: Array.from(new Map(copsoqCards.map((card) => [card.id, card])).values()),
    orphanCopsoqCards,
  };
}
