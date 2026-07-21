import { describe, expect, it } from "vitest";
import { COPSOQ_PIPE_ID } from "@/src/core/constants/pipefy.constants";
import { addCopsoqChildrenFromDetails } from "@/src/core/use-cases/sync-dashboard.use-case";
import type { CardDetails, CardNode } from "@/src/types/dashboard";

const ROADMAP_PIPE = "302370343";

function copsoqChild(id: string) {
  return { id, title: "Pesquisa", pipe: { id: COPSOQ_PIPE_ID }, current_phase: null, fields: [] };
}

// Card raiz cujo detalhe em cache carrega filho SST e, dentro dele, os netos COPSOQ.
function rootDetailsWithGrandchildren(copsoqIds: string[]): CardDetails {
  return {
    id: "root-1",
    title: "Empresa",
    fields: [],
    phases_history: [],
    child_relations: [
      {
        cards: [
          {
            id: "child-1",
            title: "AEP",
            pipe: { id: ROADMAP_PIPE },
            current_phase: null,
            fields: [],
            child_relations: [{ cards: copsoqIds.map(copsoqChild) }],
          },
        ],
      },
    ],
  } as unknown as CardDetails;
}

function detailsWithDirectChildren(copsoqIds: string[]): CardDetails {
  return {
    id: "child-1",
    title: "AEP",
    fields: [],
    phases_history: [],
    child_relations: [{ cards: copsoqIds.map(copsoqChild) }],
  } as unknown as CardDetails;
}

function scanned(id: string): CardNode {
  return { id, title: "Pesquisa", pipe: { id: COPSOQ_PIPE_ID }, current_phase: null, fields: [] } as unknown as CardNode;
}

describe("addCopsoqChildrenFromDetails — pesquisas excluídas no Pipefy", () => {
  it("descarta neto COPSOQ que o scan do pipe não encontrou (caso AEROPART)", () => {
    const detailsById = new Map([["root-1", rootDetailsWithGrandchildren(["copsoq-morto"])]]);
    const live = new Set(["copsoq-vivo"]);

    const result = addCopsoqChildrenFromDetails([scanned("copsoq-vivo")], detailsById, live);

    expect(result.map((card) => card.id)).toEqual(["copsoq-vivo"]);
  });

  it("descarta filho COPSOQ direto que o scan não encontrou", () => {
    const detailsById = new Map([["child-1", detailsWithDirectChildren(["copsoq-morto"])]]);

    const result = addCopsoqChildrenFromDetails([scanned("copsoq-vivo")], detailsById, new Set(["copsoq-vivo"]));

    expect(result.map((card) => card.id)).toEqual(["copsoq-vivo"]);
  });

  it("mantém pesquisa em cache que o scan confirmou viva", () => {
    const detailsById = new Map([["root-1", rootDetailsWithGrandchildren(["copsoq-vivo"])]]);

    const result = addCopsoqChildrenFromDetails([], detailsById, new Set(["copsoq-vivo"]));

    expect(result.map((card) => card.id)).toEqual(["copsoq-vivo"]);
  });

  it("sem scan disponível, preserva o comportamento antigo e não descarta nada", () => {
    const detailsById = new Map([["root-1", rootDetailsWithGrandchildren(["copsoq-a", "copsoq-b"])]]);

    const result = addCopsoqChildrenFromDetails([], detailsById, null);

    expect(result.map((card) => card.id).sort()).toEqual(["copsoq-a", "copsoq-b"]);
  });

  it("ignora filhos que não são do pipe COPSOQ", () => {
    const detailsById = new Map([["child-1", detailsWithDirectChildren([])]]);
    const outroPipe = {
      id: "child-1",
      title: "AEP",
      fields: [],
      phases_history: [],
      child_relations: [{ cards: [{ id: "outro", title: "X", pipe: { id: "999" }, current_phase: null, fields: [] }] }],
    } as unknown as CardDetails;
    detailsById.set("child-1", outroPipe);

    const result = addCopsoqChildrenFromDetails([], detailsById, new Set(["outro"]));

    expect(result).toEqual([]);
  });
});
