import { pesquisaTipoToDemandType } from "@/src/core/services/demand-classification.service";
import { diffDaysBetween, normalizeText } from "@/src/core/services/pipefy-row.service";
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
  OUTROS: "Não classificado",
};
const DEMAND_ORDER: FlowDemandType[] = ["AEP", "AET", "RDT", "MAPEAMENTO PSIC.", "PGR", "OUTROS"];
const DEMAND_SET = new Set<FlowDemandType>(DEMAND_ORDER);

// Macrofases exibidas no modal. Elas agrupam várias fases reais do Pipefy em uma leitura operacional.
const ROADMAP_STAGE_DEFS = [
  { id: "kickoff", label: "Kick-off", match: (name: string) => name.includes("triagem") || name.includes("analise") },
  { id: "visita", label: "Agendamento de Visita", match: (name: string) => name.includes("agend") || name.includes("visita") },
  { id: "pesquisa", label: "Pesquisa COPSOQ", match: (name: string) => name.includes("pesquisa") || name.includes("copsoq") },
  {
    id: "laudo",
    label: "Laudo / Relatório",
    match: (name: string) =>
      name.includes("relatorio") ||
      name.includes("laudo") ||
      name.includes("elaboracao") ||
      name.includes("controle de qualidade") ||
      name.includes("apresentacao"),
  },
  { id: "pgr", label: "PGR / Aprovação", match: (name: string) => name.includes("pgr") || name.includes("aprov") },
] as const;

// Subfluxo COPSOQ que aparece aninhado dentro da macroetapa Pesquisa.
const COPSOQ_STAGE_DEFS = [
  { id: "em-pesquisa", label: "Em Pesquisa", match: (name: string) => name.includes("em pesquisa") },
  { id: "checklist", label: "Checklist", match: (name: string) => name.includes("checklist") },
  { id: "avaliacao", label: "Avaliação", match: (name: string) => name.includes("avali") },
  { id: "laudo", label: "Laudo", match: (name: string) => name.includes("laudo") },
  { id: "finalizado", label: "Finalizado", match: (name: string) => name.includes("final") },
] as const;

function isDoneHistory(item: PhaseHistory | undefined) {
  return Boolean(item?.lastTimeOut || (item?.duration ?? 0) > 0);
}

// O modal usa dias corridos do histórico apenas como pista visual de permanência na etapa.
function stageDays(item: PhaseHistory | undefined) {
  if (!item?.firstTimeIn) return null;
  const end = item.lastTimeOut ?? new Date().toISOString();
  return diffDaysBetween(item.firstTimeIn, end);
}

function flowKeyFromValues(empresa: string | null | undefined, grupo: string | null | undefined) {
  const empresaKey = normalizeText(empresa);
  const grupoKey = normalizeText(grupo);
  return `${grupoKey || empresaKey}|${empresaKey}`;
}

function flowKeyFromRow(row: DashboardRow) {
  return flowKeyFromValues(row.empresa, row.grupoEmpresa);
}

function flowKeyFromPesquisa(item: PesquisaSnapshotItem) {
  return flowKeyFromValues(item.empresa, item.grupoEmpresa);
}

// A seleção do modal deve reunir linhas da mesma empresa/grupo sem misturar empresas homônimas de outro grupo.
function matchesSelected(row: DashboardRow, selected: DashboardRow) {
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
function buildRoadmapStages(rows: DashboardRow[], copsoqItems: PesquisaSnapshotItem[]): Nr1FlowStage[] {
  const histories = rows.flatMap((row) => row.phasesHistory ?? []);
  const currentPhaseNames = new Set(rows.map((row) => normalizeText(row.faseAtual)).filter(Boolean));
  const hasCopsoq = copsoqItems.length > 0 || rows.some((row) => row.statusCopsoq);
  const copsoqDone = copsoqItems.some((item) => normalizeText(item.faseAtual).includes("final"));

  return ROADMAP_STAGE_DEFS.map((stage, index) => {
    const matching = histories.find((item) => stage.match(normalizeText(item.phase?.name)));
    const isCurrent =
      Array.from(currentPhaseNames).some((phaseName) => stage.match(phaseName)) ||
      (stage.id === "pesquisa" && copsoqItems.some((item) => item.isEmAndamento));
    const isDone =
      isDoneHistory(matching) ||
      (stage.id === "pesquisa" && hasCopsoq && (copsoqDone || !isCurrent)) ||
      rows.some((row) => row.operational.stepper[index]?.status === "concluido");
    const status: FlowStageStatus = isCurrent ? "current" : isDone ? "done" : "pending";
    return {
      id: stage.id,
      label: stage.label,
      status,
      days: stageDays(matching),
    };
  });
}

// Calcula o estado visual do subfluxo COPSOQ. Finalizado libera todas as etapas anteriores.
function buildCopsoqStages(items: PesquisaSnapshotItem[]): Nr1FlowStage[] {
  const histories = items.flatMap((item) => item.phasesHistory ?? []);
  const currentPhaseNames = items.map((item) => normalizeText(item.faseAtual)).filter(Boolean);
  const isFinalized = currentPhaseNames.some((name) => name.includes("final"));

  return COPSOQ_STAGE_DEFS.map((stage) => {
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
    };
  });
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

// Rótulo humano do pacote contratado exibido no topo do modal.
function serviceLabel(demands: FlowDemandType[]) {
  if (demands.includes("AEP") && demands.includes("AET")) return "Pacote AEP -> AET";
  if (demands.length === 1) return DEMAND_LABELS[demands[0]];
  if (demands.length > 1) return demands.map((demand) => DEMAND_LABELS[demand]).join(" -> ");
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
  const label =
    typeof runtimeRow.servicePackageLabel === "string" && runtimeRow.servicePackageLabel.trim()
      ? runtimeRow.servicePackageLabel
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
    servicePlans.find((plan) => plan.label && plan.label !== "Não classificado") ?? resolveRowServicePlan(fallback);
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

  // Primeiro entram os ramos previstos pelo serviço contratado.
  servicePlan.demands.forEach((type) => demandTypes.add(type));
  // Depois entram ramos que aparecem na execução, respeitando o pacote quando ele está claro.
  selectedRows.forEach((row) => {
    if (plannedDemandTypes.size > 0 && !plannedDemandTypes.has("OUTROS")) {
      const rowDemand = normalizeDemandType(row.tipoDemanda);
      if (plannedDemandTypes.has(rowDemand)) demandTypes.add(rowDemand);
      return;
    }
    demandTypes.add(normalizeDemandType(row.tipoDemanda));
  });
  // Por fim, COPSOQ relacionado pode revelar uma demanda que ainda não apareceu na linha principal.
  selectedPesquisaItems.forEach((item) => demandTypes.add(pesquisaTipoToDemandType(item.tipo)));
  if (demandTypes.size === 0) demandTypes.add(selected.tipoDemanda);

  const demands: Nr1FlowDemand[] = Array.from(demandTypes)
    .sort((a, b) => DEMAND_ORDER.indexOf(a) - DEMAND_ORDER.indexOf(b))
    .map((type) => {
      const demandRows = selectedRows.filter((row) => normalizeDemandType(row.tipoDemanda) === type);
      const demandCopsoq = selectedPesquisaItems.filter((item) => pesquisaTipoToDemandType(item.tipo) === type);
      const roadmapStages = buildRoadmapStages(demandRows, demandCopsoq);
      const copsoqStages = buildCopsoqStages(demandCopsoq);
      const rootCardIds = new Set<string>();
      const executionCardIds = new Set<string>();

      // IDs ficam separados para o modal mostrar avô, filho e pesquisa nos lugares corretos.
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

export function buildDemandVolumeByJourney(rows: DashboardRow[], pesquisaItems: PesquisaSnapshotItem[]) {
  const volume: Record<FlowDemandType, number> = {
    AEP: 0,
    AET: 0,
    RDT: 0,
    "MAPEAMENTO PSIC.": 0,
    PGR: 0,
    OUTROS: 0,
  };
  const seen = new Set<string>();
  rows.forEach((row) => {
    const demand = normalizeDemandType(row.tipoDemanda);
    const key = `${flowKeyFromRow(row)}|${demand}`;
    if (seen.has(key)) return;
    seen.add(key);
    volume[demand] += 1;
  });
  pesquisaItems.forEach((item) => {
    const demand = pesquisaTipoToDemandType(item.tipo);
    const key = `${flowKeyFromPesquisa(item)}|${demand}`;
    if (seen.has(key)) return;
    seen.add(key);
    volume[demand] += 1;
  });
  return volume;
}
