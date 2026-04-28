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

function matchesSelected(row: DashboardRow, selected: DashboardRow) {
  const selectedEmpresa = normalizeText(selected.empresa);
  const selectedGroup = normalizeText(selected.grupoEmpresa);
  const rowEmpresa = normalizeText(row.empresa);
  const rowGroup = normalizeText(row.grupoEmpresa);
  return rowEmpresa === selectedEmpresa || (Boolean(selectedGroup) && rowGroup === selectedGroup && rowEmpresa === selectedEmpresa);
}

function matchesSelectedPesquisa(item: PesquisaSnapshotItem, selected: DashboardRow, selectedRowIds: Set<string>) {
  if (item.parentIds.some((id) => selectedRowIds.has(id))) return true;
  return flowKeyFromPesquisa(item) === flowKeyFromRow(selected) || normalizeText(item.empresa) === normalizeText(selected.empresa);
}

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

function demandStatus(roadmapStages: Nr1FlowStage[], copsoqStages: Nr1FlowStage[]): FlowStageStatus {
  if ([...roadmapStages, ...copsoqStages].some((stage) => stage.status === "current")) return "current";
  if ([...roadmapStages, ...copsoqStages].some((stage) => stage.status === "done")) return "done";
  return "pending";
}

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
  const demandTypes = new Set<FlowDemandType>();

  selectedRows.forEach((row) => demandTypes.add(row.tipoDemanda));
  selectedPesquisaItems.forEach((item) => demandTypes.add(pesquisaTipoToDemandType(item.tipo)));
  if (demandTypes.size === 0) demandTypes.add(selected.tipoDemanda);

  const demands: Nr1FlowDemand[] = Array.from(demandTypes)
    .sort((a, b) => ["AEP", "AET", "RDT", "MAPEAMENTO PSIC.", "PGR", "OUTROS"].indexOf(a) - ["AEP", "AET", "RDT", "MAPEAMENTO PSIC.", "PGR", "OUTROS"].indexOf(b))
    .map((type) => {
      const demandRows = selectedRows.filter((row) => row.tipoDemanda === type);
      const demandCopsoq = selectedPesquisaItems.filter((item) => pesquisaTipoToDemandType(item.tipo) === type);
      const roadmapStages = buildRoadmapStages(demandRows.length ? demandRows : selectedRows, demandCopsoq);
      const copsoqStages = buildCopsoqStages(demandCopsoq);
      return {
        type,
        label: DEMAND_LABELS[type],
        status: demandStatus(roadmapStages, copsoqStages),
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
    const key = `${flowKeyFromRow(row)}|${row.tipoDemanda}`;
    if (seen.has(key)) return;
    seen.add(key);
    volume[row.tipoDemanda] += 1;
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
