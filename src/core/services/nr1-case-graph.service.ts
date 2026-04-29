import { pesquisaTipoToDemandType, resolveDemandTypeFromExecutionCard } from "@/src/core/services/demand-classification.service";
import type { CardNode, FlowDemandType } from "@/src/types/dashboard";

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

function parentIdsOf(card: CardNode) {
  return (card.parent_relations?.cards ?? []).map((parent) => parent.id).filter(Boolean);
}

function normalizeKey(value: string | null | undefined) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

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

function isHiddenExecutionChild(card: CardNode) {
  return isYes(fieldValue(card, ["card_filho_ocutlo", "card_filho_oculto"]));
}

function titleKey(card: CardNode) {
  return normalizeKey(card.title);
}

function dateKey(value: string | null) {
  const normalized = normalizeKey(value);
  const iso = normalized.match(/(\d{4})\s+(\d{2})\s+(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = normalized.match(/(\d{1,2})\s+(\d{1,2})\s+(\d{4})/);
  if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;

  const months: Record<string, string> = {
    janeiro: "01",
    fevereiro: "02",
    marco: "03",
    abril: "04",
    maio: "05",
    junho: "06",
    julho: "07",
    agosto: "08",
    setembro: "09",
    outubro: "10",
    novembro: "11",
    dezembro: "12",
  };
  const long = normalized.match(/(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/);
  if (long && months[long[2]]) return `${long[3]}-${months[long[2]]}-${long[1].padStart(2, "0")}`;
  return null;
}

function creationDateKey(card: CardNode) {
  return dateKey(fieldValue(card, ["data_card_filho", "data_de_cria_o_do_card", "data_de_criacao_do_card"]));
}

function demandType(card: CardNode): FlowDemandType {
  const explicit = fieldValue(card, ["objetivo_da_an_lise", "etiqueta_st", "etiquetas_ajuste", "tipo_de_documento_secundario"]);
  const text = normalizeKey([explicit, card.title].filter(Boolean).join(" "));
  if (text.includes("aet") || text.includes("trabalho")) return "AET";
  if (text.includes("aep") || text.includes("preliminar")) return "AEP";
  if (text.includes("psicossocial") || text.includes("mapeamento")) return "MAPEAMENTO PSIC.";
  if (text.includes("rdt")) return "RDT";
  return resolveDemandTypeFromExecutionCard({ title: card.title, fields: card.fields });
}

function copsoqDemandType(card: CardNode): FlowDemandType {
  const explicit = fieldValue(card, ["etiqueta_de_servi_o", "objetivo_da_an_lise"]);
  const text = normalizeKey([explicit, card.title].filter(Boolean).join(" "));
  if (text.includes("aet") || text.includes("trabalho")) return "AET";
  if (text.includes("aep") || text.includes("preliminar")) return "AEP";
  if (text.includes("psicossocial") || text.includes("mapeamento")) return "MAPEAMENTO PSIC.";
  return pesquisaTipoToDemandType("AEP");
}

export function buildNr1CaseGraph({
  roadmapCards,
  copsoqCards,
}: {
  roadmapCards: CardNode[];
  copsoqCards: CardNode[];
}): Nr1CaseGraph {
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

  const copsoqByDemandId = new Map<string, CardNode[]>();
  const relationSourceByDemandId = new Map<string, Nr1CaseDemand["relationSource"]>();
  const orphanCopsoqCards: CardNode[] = [];

  function addCopsoqToDemand(demandId: string, card: CardNode, source: Nr1CaseDemand["relationSource"]) {
    const current = copsoqByDemandId.get(demandId) ?? [];
    if (!current.some((item) => item.id === card.id)) current.push(card);
    copsoqByDemandId.set(demandId, current);
    const previous = relationSourceByDemandId.get(demandId);
    if (previous !== "pipefy-relation") relationSourceByDemandId.set(demandId, source);
  }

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

  const allDemandCards = Array.from(childCardsByRootId.values()).flat();
  copsoqCards.forEach((card) => {
    if (parentIdsOf(card).some((id) => roadmapById.has(id))) return;
    const cardTitleKey = titleKey(card);
    const cardDateKey = creationDateKey(card);
    const cardDemand = copsoqDemandType(card);
    const matchingDemand = allDemandCards.find((demand) => {
      if (titleKey(demand) !== cardTitleKey) return false;
      if (demandType(demand) !== cardDemand) return false;
      const demandDateKey = creationDateKey(demand);
      return !cardDateKey || !demandDateKey || cardDateKey === demandDateKey;
    });
    if (!matchingDemand) return;
    addCopsoqToDemand(matchingDemand.id, card, "legacy-diagnostic");
    const orphanIndex = orphanCopsoqCards.findIndex((item) => item.id === card.id);
    if (orphanIndex >= 0) orphanCopsoqCards.splice(orphanIndex, 1);
  });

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
