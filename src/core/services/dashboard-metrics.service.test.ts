import { describe, expect, it } from "vitest";
import { calculateBigNumbers } from "@/src/core/services/dashboard-metrics.service";
import { makeRow } from "@/src/test/fixtures";

const inicioNoMesAtual = new Date().toISOString();

describe("calculateBigNumbers — volume e fluxo por jornada", () => {
  it("duas jornadas da mesma empresa (roots diferentes) contam separadas", () => {
    const jornadaA = makeRow({
      id: "aep-A",
      empresa: "Expresso 2000",
      rootCardId: "root-A",
      dataInicioFluxo: inicioNoMesAtual,
    });
    const jornadaB = makeRow({
      id: "aep-B",
      empresa: "Expresso 2000",
      rootCardId: "root-B",
      dataInicioFluxo: inicioNoMesAtual,
    });

    const metrics = calculateBigNumbers([jornadaA, jornadaB]);
    const mesAtual = metrics.fluxoMensal[metrics.fluxoMensal.length - 1];

    expect(metrics.volumeTipoDemanda.AEP).toBe(2);
    expect(mesAtual.iniciados).toBe(2);
    expect(metrics.fluxoComposicao.map((item) => item.rootCardId).sort()).toEqual(["root-A", "root-B"]);
  });

  it("linhas da mesma jornada (mesmo rootCardId) contam uma vez", () => {
    const pai = makeRow({
      id: "root-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      dataInicioFluxo: inicioNoMesAtual,
    });
    const filho = makeRow({
      id: "child-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      dataInicioFluxo: inicioNoMesAtual,
    });

    const metrics = calculateBigNumbers([pai, filho]);
    const mesAtual = metrics.fluxoMensal[metrics.fluxoMensal.length - 1];

    expect(metrics.volumeTipoDemanda.AEP).toBe(1);
    expect(mesAtual.iniciados).toBe(1);
  });

  it("jornada iniciada fora da janela de 6 meses fica de fora do volume", () => {
    const antiga = makeRow({
      id: "old-1",
      empresa: "Alfa",
      rootCardId: "root-old",
      dataInicioFluxo: "2020-01-15T00:00:00.000Z",
    });

    const metrics = calculateBigNumbers([antiga]);

    expect(metrics.volumeTipoDemanda.AEP).toBe(0);
    expect(metrics.fluxoMensal.every((mes) => mes.iniciados === 0)).toBe(true);
  });

  it("jornada com AEP e AET soma nos dois tipos de demanda", () => {
    const aep = makeRow({
      id: "child-aep",
      empresa: "Alfa",
      rootCardId: "root-1",
      tipoDemanda: "AEP",
      dataInicioFluxo: inicioNoMesAtual,
    });
    const aet = makeRow({
      id: "child-aet",
      empresa: "Alfa",
      rootCardId: "root-1",
      tipoDemanda: "AET",
      dataInicioFluxo: inicioNoMesAtual,
    });

    const metrics = calculateBigNumbers([aep, aet]);
    const mesAtual = metrics.fluxoMensal[metrics.fluxoMensal.length - 1];

    expect(metrics.volumeTipoDemanda.AEP).toBe(1);
    expect(metrics.volumeTipoDemanda.AET).toBe(1);
    expect(mesAtual.iniciados).toBe(1);
  });
});
