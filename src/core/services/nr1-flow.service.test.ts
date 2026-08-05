import { describe, expect, it } from "vitest";
import { buildNr1FlowTree } from "@/src/core/services/nr1-flow.service";
import { makePesquisa, makeRow } from "@/src/test/fixtures";
import type { PhaseHistory } from "@/src/types/dashboard";

describe("buildNr1FlowTree — comportamento preservado", () => {
  it("reúne demandas AEP e AET da mesma jornada (mesmo rootCardId)", () => {
    const aep = makeRow({
      id: "child-aep",
      empresa: "Alfa",
      rootCardId: "root-1",
      tipoDemanda: "AEP",
      serviceDemandTypes: ["AEP", "AET"],
      faseAtual: "Agendamento de Visita Externa",
    });
    const aet = makeRow({
      id: "child-aet",
      empresa: "Alfa",
      rootCardId: "root-1",
      tipoDemanda: "AET",
      serviceDemandTypes: ["AEP", "AET"],
      faseAtual: "Triagem Técnica (Segurança do Trabalho)",
    });

    const tree = buildNr1FlowTree({ selected: aep, rows: [aep, aet], pesquisaItems: [] });

    expect(tree.demands.map((demand) => demand.type)).toEqual(["AEP", "AET"]);
    expect(tree.servicePackageLabel).toBe("Pacote AEP -> AET");
    expect(tree.demands.every((demand) => demand.rootCardIds.includes("root-1"))).toBe(true);
  });

  it("agrupa card pai e filho oculto que compartilham o mesmo rootCardId", () => {
    const pai = makeRow({ id: "root-1", empresa: "Alfa", rootCardId: "root-1", faseAtual: "ARQUIVO" });
    const filho = makeRow({
      id: "child-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      faseAtual: "Aguardando Relatórios",
    });

    const tree = buildNr1FlowTree({ selected: pai, rows: [pai, filho], pesquisaItems: [] });

    expect(tree.demands).toHaveLength(1);
    expect(tree.demands[0].rowsCount).toBe(2);
    expect(tree.demands[0].executionCardIds.sort()).toEqual(["child-1", "root-1"]);
  });

  it("vincula pesquisa COPSOQ pelos parentIds das linhas selecionadas", () => {
    const row = makeRow({
      id: "child-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      relatedCopsoqCardIds: ["copsoq-1"],
      faseAtual: "Pesquisa COPSOQ",
    });
    const pesquisa = makePesquisa({ id: "copsoq-1", parentIds: ["child-1"], empresa: "Alfa" });

    const tree = buildNr1FlowTree({ selected: row, rows: [row], pesquisaItems: [pesquisa] });

    expect(tree.demands[0].copsoqCardIds).toEqual(["copsoq-1"]);
    expect(tree.demands[0].copsoqCount).toBe(1);
  });

  it("pesquisa cujo parentId não pertence à seleção fica de fora", () => {
    const row = makeRow({ id: "child-1", empresa: "Alfa", rootCardId: "root-1" });
    const alheia = makePesquisa({ id: "copsoq-x", parentIds: ["outro-card"], empresa: "Alfa" });

    const tree = buildNr1FlowTree({ selected: row, rows: [row], pesquisaItems: [alheia] });

    expect(tree.demands[0].copsoqCardIds).toEqual([]);
  });

  it("usa o maior lead time entre as linhas da jornada", () => {
    const rowA = makeRow({ id: "a", empresa: "Alfa", rootCardId: "root-1", leadTimeTotalDays: 10 });
    const rowB = makeRow({ id: "b", empresa: "Alfa", rootCardId: "root-1", leadTimeTotalDays: 45 });

    const tree = buildNr1FlowTree({ selected: rowA, rows: [rowA, rowB], pesquisaItems: [] });

    expect(tree.leadTimeDays).toBe(45);
  });

  it("não exibe ramo RDT mesmo quando a linha é RDT", () => {
    const rdt = makeRow({
      id: "rdt-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      tipoDemanda: "RDT",
      serviceDemandTypes: ["RDT"],
    });

    const tree = buildNr1FlowTree({ selected: rdt, rows: [rdt], pesquisaItems: [] });

    expect(tree.demands.some((demand) => demand.type === "RDT")).toBe(false);
  });

  it("marca a macroetapa de visita como atual pela fase corrente", () => {
    const row = makeRow({
      id: "child-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      faseAtual: "Agendamento de Visita Externa",
    });

    const tree = buildNr1FlowTree({ selected: row, rows: [row], pesquisaItems: [] });
    const visita = tree.demands[0].roadmapStages.find((stage) => stage.id === "visita");

    expect(visita?.status).toBe("current");
  });
});

describe("buildNr1FlowTree — 'Demandas Aprovadas' não é a aprovação final", () => {
  // Histórico real do card AEP 1332488355 (SESC - BOTAFOGO): 5 segundos na fase de roteamento.
  const historico: PhaseHistory[] = [
    { phase: { name: "Triagem Técnica (Segurança do Trabalho)" }, firstTimeIn: "2026-04-08T12:04:57Z", lastTimeOut: "2026-04-13T13:22:26Z", duration: 431817 },
    { phase: { name: "Agendamento de Visita Externa" }, firstTimeIn: "2026-04-13T13:22:26Z", lastTimeOut: "2026-04-30T13:03:31Z", duration: 312787 },
    { phase: { name: "Demandas Aprovadas (Segurança do Trabalho)" }, firstTimeIn: "2026-04-13T13:22:14Z", lastTimeOut: "2026-04-13T13:22:19Z", duration: 5 },
    { phase: { name: "Aguardando Relatórios" }, firstTimeIn: "2026-04-16T13:21:33Z", lastTimeOut: null, duration: 6976288 },
  ];

  it("não marca Aprovação como concluída por causa da fase de roteamento", () => {
    const row = makeRow({
      id: "child-1",
      empresa: "SESC",
      rootCardId: "root-1",
      tipoDemanda: "AEP",
      faseAtual: "Aguardando Relatórios",
      phasesHistory: historico,
    });

    const tree = buildNr1FlowTree({ selected: row, rows: [row], pesquisaItems: [] });
    const aprovacao = tree.demands[0].roadmapStages.find((stage) => stage.id === "aprovacao");

    expect(aprovacao?.status).toBe("pending");
    expect(aprovacao?.days).toBeNull();
  });

  it("continua marcando Aprovação quando o card chega na apresentação ao cliente", () => {
    const row = makeRow({
      id: "child-1",
      empresa: "SESC",
      rootCardId: "root-1",
      tipoDemanda: "AEP",
      faseAtual: "Aguardando Apresentação ao Cliente - NR1",
      phasesHistory: [
        ...historico,
        { phase: { name: "Aguardando Apresentação ao Cliente - NR1" }, firstTimeIn: "2026-08-01T00:00:00Z", lastTimeOut: null, duration: 100 },
      ],
    });

    const tree = buildNr1FlowTree({ selected: row, rows: [row], pesquisaItems: [] });
    const aprovacao = tree.demands[0].roadmapStages.find((stage) => stage.id === "aprovacao");

    expect(aprovacao?.status).toBe("current");
  });
});

describe("buildNr1FlowTree — subfluxo COPSOQ com etapa pulada", () => {
  function buildCopsoq(faseAtual: string, phasesHistory: PhaseHistory[] = []) {
    const row = makeRow({
      id: "child-1",
      empresa: "Alfa",
      rootCardId: "root-1",
      tipoDemanda: "AEP",
      relatedCopsoqCardIds: ["copsoq-1"],
      faseAtual: "Pesquisa COPSOQ",
    });
    const pesquisa = makePesquisa({ id: "copsoq-1", parentIds: ["child-1"], empresa: "Alfa", faseAtual, phasesHistory });
    const tree = buildNr1FlowTree({ selected: row, rows: [row], pesquisaItems: [pesquisa] });
    return tree.demands[0].copsoqStages;
  }

  const emPesquisaConcluida: PhaseHistory[] = [
    { phase: { name: "Em Pesquisa" }, firstTimeIn: "2026-05-01T00:00:00Z", lastTimeOut: "2026-07-24T00:00:00Z", duration: 84 },
    { phase: { name: "Avaliação" }, firstTimeIn: "2026-07-24T00:00:00Z", lastTimeOut: null, duration: null },
  ];

  it("preenche Checklist quando a pesquisa pulou a fase e já está em Avaliação", () => {
    const stages = buildCopsoq("Avaliação", emPesquisaConcluida);
    const byId = Object.fromEntries(stages.map((stage) => [stage.id, stage]));

    expect(byId["em-pesquisa"].status).toBe("done");
    expect(byId.checklist.status).toBe("done");
    expect(byId.checklist.days).toBeNull();
    expect(byId.avaliacao.status).toBe("current");
    expect(byId.laudo.status).toBe("pending");
    expect(byId.finalizado.status).toBe("pending");
  });

  it("não antecipa Checklist enquanto a pesquisa ainda está em coleta", () => {
    const stages = buildCopsoq("Em Pesquisa", [
      { phase: { name: "Em Pesquisa" }, firstTimeIn: "2026-05-01T00:00:00Z", lastTimeOut: null, duration: null },
    ]);
    const byId = Object.fromEntries(stages.map((stage) => [stage.id, stage]));

    expect(byId["em-pesquisa"].status).toBe("current");
    expect(byId.checklist.status).toBe("pending");
    expect(byId.avaliacao.status).toBe("pending");
  });
});

describe("buildNr1FlowTree — jornadas independentes da mesma empresa", () => {
  const empresa = "Expresso 2000 (Expresso M2000)";

  function makeTwoJourneys() {
    const jornadaA = makeRow({
      id: "aep-A",
      empresa,
      rootCardId: "root-A",
      relatedCopsoqCardIds: ["copsoq-A"],
      faseAtual: "Agendamento de Visita Externa",
      leadTimeTotalDays: 12,
    });
    const jornadaB = makeRow({
      id: "aep-B",
      empresa,
      rootCardId: "root-B",
      relatedCopsoqCardIds: ["copsoq-B"],
      faseAtual: "Aguardando Relatórios",
      leadTimeTotalDays: 30,
    });
    const pesquisaA = makePesquisa({ id: "copsoq-A", parentIds: ["aep-A"], empresa });
    const pesquisaB = makePesquisa({ id: "copsoq-B", parentIds: ["aep-B"], empresa });
    return { jornadaA, jornadaB, pesquisaA, pesquisaB };
  }

  it("não funde jornadas com rootCardId diferentes", () => {
    const { jornadaA, jornadaB, pesquisaA, pesquisaB } = makeTwoJourneys();

    const tree = buildNr1FlowTree({
      selected: jornadaA,
      rows: [jornadaA, jornadaB],
      pesquisaItems: [pesquisaA, pesquisaB],
    });

    expect(tree.demands).toHaveLength(1);
    expect(tree.demands[0].rootCardIds).toEqual(["root-A"]);
    expect(tree.demands[0].executionCardIds).toEqual(["aep-A"]);
    expect(tree.demands[0].copsoqCardIds).toEqual(["copsoq-A"]);
    expect(tree.leadTimeDays).toBe(12);
  });

  it("cada jornada enxerga apenas a própria pesquisa e fase", () => {
    const { jornadaA, jornadaB, pesquisaA, pesquisaB } = makeTwoJourneys();

    const treeB = buildNr1FlowTree({
      selected: jornadaB,
      rows: [jornadaA, jornadaB],
      pesquisaItems: [pesquisaA, pesquisaB],
    });

    expect(treeB.demands[0].copsoqCardIds).toEqual(["copsoq-B"]);
    expect(treeB.leadTimeDays).toBe(30);
  });

  it("mantém o fallback por empresa quando falta rootCardId (cache antigo)", () => {
    const nova = makeRow({ id: "aep-A", empresa, rootCardId: "root-A" });
    const legada = makeRow({ id: "aep-legacy", empresa, rootCardId: "" });

    const tree = buildNr1FlowTree({ selected: nova, rows: [nova, legada], pesquisaItems: [] });

    expect(tree.demands[0].executionCardIds.sort()).toEqual(["aep-A", "aep-legacy"]);
  });

  it("empresas homônimas de grupos diferentes não se misturam quando os roots diferem", () => {
    const filialX = makeRow({ id: "x", empresa: "Matriz", grupoEmpresa: "Grupo X", rootCardId: "root-x" });
    const filialY = makeRow({ id: "y", empresa: "Matriz", grupoEmpresa: "Grupo Y", rootCardId: "root-y" });

    const tree = buildNr1FlowTree({ selected: filialX, rows: [filialX, filialY], pesquisaItems: [] });

    expect(tree.demands[0].executionCardIds).toEqual(["x"]);
  });
});
