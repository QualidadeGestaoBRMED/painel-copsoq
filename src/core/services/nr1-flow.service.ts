import { pesquisaTipoToDemandType } from "@/src/core/services/demand-classification.service";
import { diffDaysBetween } from "@/src/core/utils/dates";
import { normalizeText } from "@/src/core/utils/normalize";
import { isRoteamentoDemandasAprovadas } from "@/src/core/utils/phases";
import type {
  DashboardRow,
  FlowDemandType,
  FlowStageStatus,
  Nr1FlowDemand,
  Nr1FlowStage,
  Nr1FlowTree,
  PesquisaSnapshotItem,
  PhaseHistory,
} from "@/src/types/dashboard";

const DEMAND_LABELS: Record<FlowDemandType, string> = {
  AEP: "AEP",
  AET: "AET",
  RDT: "RDT",
  "MAPEAMENTO PSIC.": "Mapeamento Psicossocial",
  PGR: "PGR",
  OUTROS: "Aguardando definição",
};
const DEMAND_ORDER: FlowDemandType[] = ["RDT", "AEP", "AET", "PGR", "MAPEAMENTO PSIC.", "OUTROS"];
const DEMAND_SET = new Set<FlowDemandType>(DEMAND_ORDER);

type RoadmapStageDef = {
  id: string;
  label: string;
  match: (name: string) => boolean;
};

const TRIAGEM_STAGE: RoadmapStageDef = {
  id: "triagem",
  label: "Triagem ST",
  match: (name) => name.includes("triagem") || name.includes("analise"),
};
const VISITA_STAGE: RoadmapStageDef = {
  id: "visita",
  label: "Agendamento de Visita",
  match: (name) => name.includes("agend") || name.includes("visita"),
};
// O rótulo da macrofase é lido também pelo status global, que compõe
// "<demanda> - <fase> / <sub-etapa>": duas cópias do texto já divergiram uma vez.
export const PESQUISA_STAGE_LABEL = "Pesquisa NR 01";

const PESQUISA_STAGE: RoadmapStageDef = {
  id: "pesquisa",
  label: PESQUISA_STAGE_LABEL,
  match: (name) => name.includes("pesquisa") || name.includes("copsoq"),
};
const AGUARDANDO_RELATORIOS_STAGE: RoadmapStageDef = {
  id: "aguardando-relatorios",
  label: "Aguardando Relatórios",
  match: (name) => name.includes("aguardando relatorio") || name.includes("aguardando relatorios"),
};
const LAUDO_STAGE: RoadmapStageDef = {
  id: "laudo",
  label: "Laudo / Relatório",
  match: (name) =>
    !name.includes("aguardando relatorio") &&
    (name.includes("relatorio") ||
      name.includes("laudo") ||
      name.includes("elaboracao") ||
      name.includes("controle de qualidade")),
};
const APROVACAO_STAGE: RoadmapStageDef = {
  id: "aprovacao",
  label: "Aprovação",
  match: (name) =>
    !isRoteamentoDemandasAprovadas(name) &&
    (name.includes("aprov") || name.includes("apresentacao") || name.includes("arquivo")),
};
const APRESENTACAO_STAGE: RoadmapStageDef = {
  id: "apresentacao",
  label: "Apresentação",
  match: (name) =>
    !isRoteamentoDemandasAprovadas(name) &&
    (name.includes("apresentacao") || name.includes("aprov") || name.includes("arquivo")),
};

// Macrofases exibidas no modal. Cada serviço tem uma jornada própria.
const ROADMAP_STAGE_DEFS_BY_DEMAND: Record<FlowDemandType, RoadmapStageDef[]> = {
  RDT: [TRIAGEM_STAGE, AGUARDANDO_RELATORIOS_STAGE, LAUDO_STAGE, APRESENTACAO_STAGE],
  AEP: [TRIAGEM_STAGE, VISITA_STAGE, PESQUISA_STAGE, LAUDO_STAGE, APROVACAO_STAGE],
  AET: [TRIAGEM_STAGE, VISITA_STAGE, PESQUISA_STAGE, LAUDO_STAGE, APRESENTACAO_STAGE],
  PGR: [
    TRIAGEM_STAGE,
    {
      id: "pgr",
      label: "PGR / Aprovação",
      match: (name) =>
        !isRoteamentoDemandasAprovadas(name) &&
        (name.includes("pgr") || name.includes("aprov") || name.includes("arquivo")),
    },
  ],
  "MAPEAMENTO PSIC.": [TRIAGEM_STAGE, VISITA_STAGE, PESQUISA_STAGE, LAUDO_STAGE, APRESENTACAO_STAGE],
  OUTROS: [TRIAGEM_STAGE, VISITA_STAGE, PESQUISA_STAGE, LAUDO_STAGE, APRESENTACAO_STAGE],
};

const DEMANDS_WITH_COPSOQ = new Set<FlowDemandType>(["AEP", "AET", "MAPEAMENTO PSIC."]);

// Subfluxo COPSOQ que aparece aninhado dentro da macroetapa Pesquisa.
const COPSOQ_STAGE_DEFS = [
  { id: "em-pesquisa", label: "Em Pesquisa", match: (name: string) => name.includes("em pesquisa") },
  { id: "checklist", label: "Checklist", match: (name: string) => name.includes("checklist") },
  { id: "avaliacao", label: "Avaliação", match: (name: string) => name.includes("avali") },
  { id: "laudo", label: "Laudo", match: (name: string) => name.includes("laudo") },
  { id: "finalizado", label: "Finalizado", match: (name: string) => name.includes("final") },
] as const;

function copsoqStageDefsForDemand(type: FlowDemandType) {
  if (type === "AET") return COPSOQ_STAGE_DEFS.filter((stage) => stage.id !== "checklist");
  return COPSOQ_STAGE_DEFS;
}

function isDoneHistory(item: PhaseHistory | undefined) {
  return Boolean(item?.lastTimeOut || (item?.duration ?? 0) > 0);
}

// Janela da etapa somando todas as fases que casam com ela (Laudo cobre elaboração,
// controle de qualidade...): entrada mais antiga e saída mais recente.
function stageWindow(items: PhaseHistory[]) {
  const starts = items.map((item) => item.firstTimeIn).filter((value): value is string => Boolean(value));
  if (starts.length === 0) return { startedAt: null, endedAt: null };
  const open = items.some((item) => item.firstTimeIn && !item.lastTimeOut);
  const ends = items.map((item) => item.lastTimeOut).filter((value): value is string => Boolean(value));
  return {
    startedAt: starts.sort()[0],
    endedAt: open || ends.length === 0 ? null : ends.sort()[ends.length - 1],
  };
}

// O modal usa dias corridos do histórico apenas como pista visual de permanência na etapa.
function stageDays(item: PhaseHistory | undefined) {
  if (!item?.firstTimeIn) return null;
  const end = item.lastTimeOut ?? new Date().toISOString();
  return diffDaysBetween(item.firstTimeIn, end);
}

// A seleção do modal reúne linhas da mesma jornada (mesmo card raiz). O fallback por empresa
// existe só para linhas de cache antigo sem rootCardId: quando ambos os roots são conhecidos e
// diferem, são contratos independentes da mesma empresa e não podem se fundir.
function matchesSelected(row: DashboardRow, selected: DashboardRow) {
  const selectedRootId = selected.rootCardId || selected.id;
  const rowRootId = row.rootCardId || row.id;
  if (selectedRootId && rowRootId && selectedRootId === rowRootId) return true;
  if (selected.rootCardId && row.rootCardId && selected.rootCardId !== row.rootCardId) return false;

  const selectedEmpresa = normalizeText(selected.empresa);
  const selectedGroup = normalizeText(selected.grupoEmpresa);
  const rowEmpresa = normalizeText(row.empresa);
  const rowGroup = normalizeText(row.grupoEmpresa);
  return rowEmpresa === selectedEmpresa || (Boolean(selectedGroup) && rowGroup === selectedGroup && rowEmpresa === selectedEmpresa);
}

// Pesquisa COPSOQ só entra no modal quando está vinculada a algum card da jornada selecionada.
function matchesSelectedPesquisa(item: PesquisaSnapshotItem, selected: DashboardRow, selectedRowIds: Set<string>) {
  return item.parentIds.some((id) => selectedRowIds.has(id));
}

// Calcula o estado visual das macrofases do Roadmap a partir de histórico, fase atual e vínculo COPSOQ.
function buildRoadmapStages(
  type: FlowDemandType,
  rows: DashboardRow[],
  copsoqItems: PesquisaSnapshotItem[],
): Nr1FlowStage[] {
  const stageDefs = ROADMAP_STAGE_DEFS_BY_DEMAND[type] ?? ROADMAP_STAGE_DEFS_BY_DEMAND.OUTROS;
  const histories = rows.flatMap((row) => row.phasesHistory ?? []);
  const currentPhaseNames = rows.map((row) => normalizeText(row.faseAtual)).filter(Boolean);
  const hasCopsoq = copsoqItems.length > 0 || rows.some((row) => row.statusCopsoq);
  const copsoqDone = copsoqItems.some((item) => normalizeText(item.faseAtual).includes("final"));
  const roadmapArchived =
    currentPhaseNames.length > 0 && currentPhaseNames.every((phaseName) => phaseName.includes("arquivo"));
  const currentStageIndex = roadmapArchived
    ? -1
    : stageDefs.findIndex((stage) => currentPhaseNames.some((phaseName) => stage.match(phaseName)));
  const latestReachedIndex = stageDefs.reduce((latest, stage, index) => {
    const reachedByHistory = histories.some((item) => item.firstTimeIn && stage.match(normalizeText(item.phase?.name)));
    const reachedByCurrent = currentPhaseNames.some((phaseName) => stage.match(phaseName));
    const reachedByCopsoq = stage.id === "pesquisa" && hasCopsoq;
    return reachedByHistory || reachedByCurrent || reachedByCopsoq ? Math.max(latest, index) : latest;
  }, -1);

  return stageDefs.map((stage, index) => {
    const matching = histories.find((item) => stage.match(normalizeText(item.phase?.name)));
    const isCurrent =
      (!roadmapArchived && currentStageIndex === index) ||
      (stage.id === "pesquisa" && copsoqItems.some((item) => item.isEmAndamento));
    const isDone =
      isDoneHistory(matching) ||
      (stage.id === "pesquisa" && hasCopsoq && (copsoqDone || !isCurrent)) ||
      roadmapArchived ||
      (currentStageIndex > index && latestReachedIndex >= index);
    const status: FlowStageStatus = isCurrent ? "current" : isDone ? "done" : "pending";
    return {
      id: stage.id,
      label: stage.label,
      status,
      days: stageDays(matching),
      ...stageWindow(histories.filter((item) => stage.match(normalizeText(item.phase?.name)))),
    };
  });
}

// Calcula o estado visual do subfluxo COPSOQ. Finalizado libera todas as etapas anteriores.
function buildCopsoqStages(type: FlowDemandType, items: PesquisaSnapshotItem[]): Nr1FlowStage[] {
  const histories = items.flatMap((item) => item.phasesHistory ?? []);
  const currentPhaseNames = items.map((item) => normalizeText(item.faseAtual)).filter(Boolean);
  const isFinalized = currentPhaseNames.some((name) => name.includes("final"));

  const stages = copsoqStageDefsForDemand(type).map((stage): Nr1FlowStage => {
    const matching = histories.find((item) => stage.match(normalizeText(item.phase?.name)));
    const isCurrent = !isFinalized && currentPhaseNames.some((phaseName) => stage.match(phaseName));
    const isDone =
      isFinalized ||
      isDoneHistory(matching) ||
      (matching?.firstTimeIn && !isCurrent && currentPhaseNames.some((phaseName) => !stage.match(phaseName)));
    return {
      id: stage.id,
      label: stage.label,
      status: isCurrent ? "current" : isDone ? "done" : "pending",
      days: stageDays(matching),
      ...stageWindow(histories.filter((item) => stage.match(normalizeText(item.phase?.name)))),
    };
  });

  // Etapas opcionais (Checklist não existe em toda pesquisa) ficariam como um buraco no meio do
  // subfluxo. Se alguma etapa posterior já foi alcançada, a anterior conta como vencida.
  const lastReached = stages.reduce((last, stage, index) => (stage.status === "pending" ? last : index), -1);
  return stages.map((stage, index) =>
    stage.status === "pending" && index < lastReached ? { ...stage, status: "done" } : stage,
  );
}

// Status do ramo: atual ganha prioridade; se não há atual mas há histórico, tratamos como concluído/iniciado.
function demandStatus(roadmapStages: Nr1FlowStage[], copsoqStages: Nr1FlowStage[]): FlowStageStatus {
  if ([...roadmapStages, ...copsoqStages].some((stage) => stage.status === "current")) return "current";
  if ([...roadmapStages, ...copsoqStages].some((stage) => stage.status === "done")) return "done";
  return "pending";
}

// Protege o modal contra snapshots antigos sem serviceDemandTypes ou com tipos fora do contrato conhecido.
function normalizeDemandType(value: unknown): FlowDemandType {
  return typeof value === "string" && DEMAND_SET.has(value as FlowDemandType) ? (value as FlowDemandType) : "OUTROS";
}

// RDT foi removido da visão do painel, mas pode aparecer em snapshots antigos / labels cacheadas.
function hideRdt<T extends FlowDemandType>(demands: T[]): T[] {
  return demands.filter((demand) => demand !== "RDT");
}

function stripRdtFromCachedLabel(label: string) {
  return label
    .replace(/\s*->\s*RDT\b/gi, "")
    .replace(/\bRDT\s*->\s*/gi, "")
    .replace(/\bRDT\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Rótulo humano do pacote contratado exibido no topo do modal.
function serviceLabel(demands: FlowDemandType[]) {
  const visible = hideRdt(demands);
  if (visible.includes("AEP") && visible.includes("AET")) return "Pacote AEP -> AET";
  if (visible.length === 1) return DEMAND_LABELS[visible[0]];
  if (visible.length > 1) return visible.map((demand) => DEMAND_LABELS[demand]).join(" -> ");
  return DEMAND_LABELS.OUTROS;
}

// Resolve o plano de serviço a partir da linha já consolidada, com fallback para cache antigo.
function resolveRowServicePlan(row: DashboardRow) {
  const runtimeRow = row as Partial<DashboardRow>;
  const explicitDemands = Array.isArray(runtimeRow.serviceDemandTypes)
    ? runtimeRow.serviceDemandTypes.map(normalizeDemandType).filter((demand) => demand !== "OUTROS")
    : [];
  const fallbackDemand = normalizeDemandType(runtimeRow.tipoDemanda);
  const demands = explicitDemands.length > 0 ? explicitDemands : [fallbackDemand];
  const uniqueDemands = Array.from(new Set(demands)).sort((a, b) => DEMAND_ORDER.indexOf(a) - DEMAND_ORDER.indexOf(b));
  const cachedLabel =
    typeof runtimeRow.servicePackageLabel === "string" ? stripRdtFromCachedLabel(runtimeRow.servicePackageLabel.trim()) : "";
  const label =
    cachedLabel && cachedLabel !== "Não classificado"
      ? cachedLabel
      : serviceLabel(uniqueDemands);
  const source =
    typeof runtimeRow.servicePackageSource === "string" && runtimeRow.servicePackageSource.trim()
      ? runtimeRow.servicePackageSource
      : "compat-cache";

  return {
    demands: uniqueDemands.length > 0 ? uniqueDemands : (["OUTROS"] as FlowDemandType[]),
    label,
    source,
  };
}

// Junta evidências das linhas da empresa para decidir quais ramos devem aparecer na árvore.
function servicePlanFromRows(rows: DashboardRow[], fallback: DashboardRow) {
  const baseRows = rows.length ? rows : [fallback];
  const rowPlans = baseRows.map(resolveRowServicePlan);
  const servicePlans = rowPlans.filter((plan) => plan.demands.some((demand) => demand !== "OUTROS"));
  const sourcePlan =
    servicePlans.find((plan) => plan.label && plan.label !== DEMAND_LABELS.OUTROS) ?? resolveRowServicePlan(fallback);
  const demands = new Set<FlowDemandType>();

  servicePlans.forEach((plan) => plan.demands.forEach((demand) => demands.add(demand)));
  if (demands.size === 0) resolveRowServicePlan(fallback).demands.forEach((demand) => demands.add(demand));

  return {
    demands: Array.from(demands).sort((a, b) => DEMAND_ORDER.indexOf(a) - DEMAND_ORDER.indexOf(b)),
    label: sourcePlan.label,
    source: sourcePlan.source,
  };
}

// Monta a árvore do modal a partir do snapshot já filtrado no front.
export function buildNr1FlowTree({
  selected,
  rows,
  pesquisaItems,
}: {
  selected: DashboardRow;
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
}): Nr1FlowTree {
  const selectedRows = rows.filter((row) => matchesSelected(row, selected));
  const selectedRowIds = new Set(selectedRows.map((row) => row.id));
  const selectedPesquisaItems = pesquisaItems.filter((item) => matchesSelectedPesquisa(item, selected, selectedRowIds));
  const servicePlan = servicePlanFromRows(selectedRows, selected);
  const plannedDemandTypes = new Set(servicePlan.demands);
  const demandTypes = new Set<FlowDemandType>();

  // O status global mostra ramos que já existem na execução. O pacote contratado só marca o ramo como previsto.
  selectedRows.forEach((row) => {
    const rowDemand = normalizeDemandType(row.tipoDemanda);
    if (rowDemand !== "OUTROS") demandTypes.add(rowDemand);
  });
  // COPSOQ relacionado pode revelar uma demanda quando ainda não há filho explícito daquele tipo.
  selectedPesquisaItems.forEach((item) => {
    const demand = pesquisaTipoToDemandType(item.tipo);
    if (plannedDemandTypes.size > 0 && !plannedDemandTypes.has("OUTROS") && !plannedDemandTypes.has(demand)) return;
    demandTypes.add(demand);
  });
  if (demandTypes.size === 0) demandTypes.add(normalizeDemandType(selected.tipoDemanda));

  const demands: Nr1FlowDemand[] = hideRdt(Array.from(demandTypes))
    .sort((a, b) => DEMAND_ORDER.indexOf(a) - DEMAND_ORDER.indexOf(b))
    .map((type) => {
      const rowsByType = selectedRows.filter((row) => normalizeDemandType(row.tipoDemanda) === type);
      const linkedCopsoqIdsByRows = new Set(rowsByType.flatMap((row) => row.relatedCopsoqCardIds));
      const demandCopsoq = DEMANDS_WITH_COPSOQ.has(type)
        ? selectedPesquisaItems.filter(
            (item) => pesquisaTipoToDemandType(item.tipo) === type || linkedCopsoqIdsByRows.has(item.id),
          )
        : [];
      const demandCopsoqIds = new Set(demandCopsoq.map((item) => item.id));
      const linkedRows = selectedRows.filter(
        (row) =>
          normalizeDemandType(row.tipoDemanda) === type ||
          row.relatedCopsoqCardIds.some((id) => demandCopsoqIds.has(id)),
      );
      const demandRows = rowsByType.length > 0 ? rowsByType : linkedRows;
      const roadmapStages = buildRoadmapStages(type, demandRows, demandCopsoq);
      const copsoqStages = buildCopsoqStages(type, demandCopsoq);
      const rootCardIds = new Set<string>();
      const executionCardIds = new Set<string>();

      // IDs ficam separados para o modal mostrar raiz, filho e pesquisa nos lugares corretos.
      demandRows.forEach((row) => {
        rootCardIds.add(row.rootCardId);
        executionCardIds.add(row.executionCardId);
      });

      return {
        type,
        label: DEMAND_LABELS[type],
        status: demandStatus(roadmapStages, copsoqStages),
        planned: plannedDemandTypes.has(type),
        rootCardIds: Array.from(rootCardIds),
        executionCardIds: Array.from(executionCardIds),
        copsoqCardIds: Array.from(new Set(demandCopsoq.map((item) => item.id))),
        roadmapStages,
        copsoqStages,
        currentRoadmapPhase: demandRows.find((row) => row.faseAtual)?.faseAtual ?? null,
        currentCopsoqPhase: demandCopsoq.find((item) => item.faseAtual)?.faseAtual ?? null,
        rowsCount: demandRows.length,
        copsoqCount: demandCopsoq.length,
      };
    });

  return {
    title: selected.empresa,
    group: selected.grupoEmpresa,
    leadTimeDays: Math.max(...selectedRows.map((row) => row.leadTimeTotalDays), selected.leadTimeTotalDays),
    servicePackageLabel: servicePlan.label,
    servicePackageSource: servicePlan.source,
    demands,
  };
}
