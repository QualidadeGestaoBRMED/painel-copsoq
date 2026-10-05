import { describe, expect, it } from "vitest";

import {
  etapasNarradas,
  ondeReforcar,
  proximaAcao,
  reforcoPorSeveridade,
  severidadeGhe,
  sintese,
} from "@/src/core/services/cliente-narrativa.service";
import type { ClientePesquisa, ClienteQuorumGhe } from "@/src/types/cliente";

function ghe(nome: string, respostas: number, meta: number): ClienteQuorumGhe {
  return { nome, setores: [], respostas, meta, colaboradores: meta * 2, atingido: respostas >= meta };
}

function pesquisa(overrides: Partial<ClientePesquisa> = {}): ClientePesquisa {
  const ghes = [ghe("GHE 1", 4, 4), ghe("GHE 2", 1, 5), ghe("GHE 3", 3, 5), ghe("GHE 4", 4, 5)];
  return {
    id: "1",
    tipo: "AEP",
    status: "atual",
    faseLabel: "Coleta de respostas",
    coletaAberta: true,
    inicioColeta: "2026-05-22T12:00:00.000Z",
    etapas: [
      { id: "em-pesquisa", label: "Coleta de respostas", status: "atual", inicio: "2026-05-22T12:00:00.000Z", fim: null },
      { id: "finalizado", label: "Encerramento", status: "pendente", inicio: null, fim: null },
    ],
    quorum: {
      atingido: false,
      percentual: 63,
      respostasConsideradas: 12,
      respostasNecessarias: 19,
      totalRespostas: 12,
      totalColaboradores: 38,
      ghes,
    },
    ...overrides,
  };
}

describe("severidadeGhe", () => {
  it("segue a escala do relatório semanal", () => {
    expect(severidadeGhe(ghe("a", 4, 4))).toBe("ok");
    expect(severidadeGhe(ghe("a", 1, 5))).toBe("critico");
    expect(severidadeGhe(ghe("a", 3, 5))).toBe("prioridade");
    expect(severidadeGhe(ghe("a", 4, 5))).toBe("atencao");
  });
});

describe("ondeReforcar", () => {
  it("lista só os grupos pendentes, do mais urgente ao menos", () => {
    expect(ondeReforcar(pesquisa()).map((item) => [item.ghe.nome, item.severidade, item.faltam])).toEqual([
      ["GHE 2", "critico", 4],
      ["GHE 3", "prioridade", 2],
      ["GHE 4", "atencao", 1],
    ]);
  });

  it("não recomenda nada com a coleta encerrada", () => {
    expect(ondeReforcar(pesquisa({ coletaAberta: false }))).toEqual([]);
  });
});

describe("reforcoPorSeveridade", () => {
  it("junta os grupos do mesmo nível numa linha só, somando o que falta", () => {
    const criticos = pesquisa({
      quorum: { ...pesquisa().quorum!, ghes: [ghe("GHE 1", 0, 4), ghe("GHE 2", 1, 5), ghe("GHE 3", 4, 5)] },
    });
    expect(reforcoPorSeveridade(criticos).map((g) => [g.severidade, g.ghes.map((x) => x.nome), g.faltam])).toEqual([
      ["critico", ["GHE 1", "GHE 2"], 8],
      ["atencao", ["GHE 3"], 1],
    ]);
  });
});

describe("textos", () => {
  it("coleta encerrada não fala em respostas faltando", () => {
    const encerrada = pesquisa({ coletaAberta: false });
    expect(proximaAcao(encerrada).texto).not.toMatch(/faltam/i);
    expect(sintese(encerrada).destaque).toMatch(/análise/);
  });

  it("coleta aberta diz quantas respostas faltam", () => {
    expect(proximaAcao(pesquisa()).texto).toContain("Faltam 7 respostas");
  });

  it("etapa ainda não alcançada é descrita pelo que vai acontecer, não como 'a iniciar'", () => {
    const [, encerramento] = etapasNarradas(pesquisa());
    expect(encerramento.descricao).toBe("Entrega dos resultados e encerramento.");
  });
});
