import { describe, expect, it } from "vitest";
import { resolvePesquisaSnapshot } from "@/src/core/services/pesquisa-snapshot.service";
import { makePesquisa } from "@/src/test/fixtures";
import type { PesquisaSnapshotPayload } from "@/src/types/dashboard";

function snapshot(status: "ready" | "degraded", ids: string[]): PesquisaSnapshotPayload {
  return {
    status,
    tmLaudoCopsoqDias: null,
    items: ids.map((id) => makePesquisa({ id, parentIds: [] })),
  };
}

describe("resolvePesquisaSnapshot", () => {
  it("pesquisa que sumiu do Pipefy não volta pela fotografia anterior", () => {
    const anterior = snapshot("ready", ["copsoq-morto", "copsoq-vivo"]);
    const atual = snapshot("ready", ["copsoq-vivo"]);

    const result = resolvePesquisaSnapshot(anterior, atual);

    expect(result?.items.map((item) => item.id)).toEqual(["copsoq-vivo"]);
  });

  it("mantém a fotografia anterior quando a atual falhou", () => {
    const anterior = snapshot("ready", ["copsoq-vivo"]);
    const atual = snapshot("degraded", []);

    const result = resolvePesquisaSnapshot(anterior, atual);

    expect(result?.status).toBe("ready");
    expect(result?.items.map((item) => item.id)).toEqual(["copsoq-vivo"]);
  });

  it("primeiro sync sem fotografia anterior usa a atual", () => {
    const atual = snapshot("ready", ["copsoq-vivo"]);

    expect(resolvePesquisaSnapshot(null, atual)).toBe(atual);
  });

  it("sem anterior e com atual degradada, devolve a degradada em vez de nada", () => {
    const atual = snapshot("degraded", []);

    expect(resolvePesquisaSnapshot(null, atual)).toBe(atual);
  });
});
