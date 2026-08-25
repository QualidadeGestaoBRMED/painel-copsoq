import { computeJornadaStatus } from "@/src/core/services/jornada-status.service";
import { buildNr1FlowTree, PESQUISA_STAGE_LABEL } from "@/src/core/services/nr1-flow.service";
import { normalizeText } from "@/src/core/utils/normalize";
import type {
  DashboardGlobalStatusView,
  DashboardRow,
  FlowStageStatus,
  Nr1FlowDemand,
  PesquisaSnapshotItem,
} from "@/src/types/dashboard";

function flowStatusToSemaforo(status: FlowStageStatus): DashboardRow["operational"]["stepper"][number]["semaforo"] {
  if (status === "done") return "verde";
  if (status === "current") return "amarelo";
  return "cinza";
}

function aggregateKickoffSemaforo(demands: Nr1FlowDemand[]) {
  const kickoffStatuses = demands
    .map((demand) => demand.roadmapStages[0]?.status)
    .filter((status): status is FlowStageStatus => Boolean(status));

  if (kickoffStatuses.some((status) => status === "current")) return "amarelo";
  if (kickoffStatuses.some((status) => status === "done")) return "verde";
  return "cinza";
}

function currentFlowPhase(demands: Nr1FlowDemand[]) {
  for (const demand of demands) {
    const roadmapStage = demand.roadmapStages.find((stage) => stage.status === "current");
    if (roadmapStage) {
      return { label: `${demand.label} - ${roadmapStage.label}`, days: roadmapStage.days };
    }

    const copsoqStage = demand.copsoqStages.find((stage) => stage.status === "current");
    if (copsoqStage) {
      return {
        label: `${demand.label} - ${PESQUISA_STAGE_LABEL} / ${copsoqStage.label}`,
        days: copsoqStage.days,
      };
    }
  }

  if (demands.length > 0 && demands.every((demand) => demand.status === "done")) {
    return { label: "Concluído", days: null };
  }

  return null;
}

function pushInto<T>(index: Map<string, T[]>, key: string, value: T) {
  const bucket = index.get(key);
  if (bucket) bucket.push(value);
  else index.set(key, [value]);
}

/**
 * Resolve o status global de uma jornada sob demanda, uma linha por vez.
 *
 * Antes isto era um `useMemo` que montava o mapa inteiro (601 jornadas) a cada
 * mudança de filtro — 70 ms de JS por keystroke, medidos com o snapshot real de
 * 728 linhas. Duas coisas estavam erradas:
 *
 *  1. `buildNr1FlowTree` e `computeJornadaStatus` recebiam as 728 linhas e os 518
 *     itens COPSOQ e varriam tudo para achar a própria jornada — O(linhas²).
 *     Agora os índices abaixo são montados uma vez por recorte e cada chamada só
 *     vê os candidatos da própria jornada.
 *  2. O mapa era calculado inteiro mesmo quando a tabela que o consome não estava
 *     montada (folha "empresa") ou mostrando apenas 25 linhas paginadas. Agora
 *     quem precisa pede, e o cache guarda o que já foi resolvido.
 *
 * Os candidatos são sempre um **superconjunto** do que os services filtrariam por
 * conta própria, e na ordem original do recorte — isso mantém o resultado idêntico
 * ao da varredura completa, inclusive nos `.find()` sensíveis a ordem.
 */
export function createGlobalStatusResolver(rows: DashboardRow[], pesquisaItems: PesquisaSnapshotItem[]) {
  const cache = new Map<string, DashboardGlobalStatusView>();

  const rowOrder = new Map<string, number>();
  // Chaveado por `rootCardId` cru: reproduz exatamente o filtro por jornada,
  // inclusive linhas de cache antigo com rootCardId vazio.
  const rowsByRootCardId = new Map<string, DashboardRow[]>();
  // Chaveado por `rootCardId || id` + por empresa normalizada: cobre os dois
  // caminhos de `matchesSelected` dentro de buildNr1FlowTree.
  const rowsByRootOrId = new Map<string, DashboardRow[]>();
  const rowsByEmpresa = new Map<string, DashboardRow[]>();

  rows.forEach((row, index) => {
    rowOrder.set(row.id, index);
    pushInto(rowsByRootCardId, row.rootCardId, row);
    pushInto(rowsByRootOrId, row.rootCardId || row.id, row);
    pushInto(rowsByEmpresa, normalizeText(row.empresa), row);
  });

  const itemOrder = new Map<string, number>();
  const itemsById = new Map<string, PesquisaSnapshotItem>();
  // Um item pode ser alcançado por qualquer um dos seus parents (parentIds) ou
  // pelo vínculo direto (linkedParentId); indexamos todos.
  const itemsByParentId = new Map<string, PesquisaSnapshotItem[]>();

  pesquisaItems.forEach((item, index) => {
    itemOrder.set(item.id, index);
    itemsById.set(item.id, item);
    item.parentIds.forEach((parentId) => pushInto(itemsByParentId, parentId, item));
    if (item.linkedParentId) pushInto(itemsByParentId, item.linkedParentId, item);
  });

  function candidateRows(selected: DashboardRow) {
    const found = new Map<string, DashboardRow>();
    const collect = (bucket: DashboardRow[] | undefined) =>
      bucket?.forEach((row) => found.set(row.id, row));

    collect(rowsByRootOrId.get(selected.rootCardId || selected.id));
    collect(rowsByEmpresa.get(normalizeText(selected.empresa)));
    if (!found.has(selected.id)) found.set(selected.id, selected);

    return Array.from(found.values()).sort(
      (a, b) => (rowOrder.get(a.id) ?? 0) - (rowOrder.get(b.id) ?? 0),
    );
  }

  function candidateItems(journeyRows: DashboardRow[]) {
    const found = new Map<string, PesquisaSnapshotItem>();
    const collectByParent = (parentId: string | null | undefined) => {
      if (!parentId) return;
      itemsByParentId.get(parentId)?.forEach((item) => found.set(item.id, item));
    };

    journeyRows.forEach((row) => {
      collectByParent(row.id);
      collectByParent(row.executionCardId);
      collectByParent(row.rootCardId);
      row.relatedCopsoqCardIds.forEach((id) => {
        const item = itemsById.get(id);
        if (item) found.set(item.id, item);
      });
    });

    return Array.from(found.values()).sort(
      (a, b) => (itemOrder.get(a.id) ?? 0) - (itemOrder.get(b.id) ?? 0),
    );
  }

  function resolve(row: DashboardRow): DashboardGlobalStatusView {
    const cached = cache.get(row.id);
    if (cached) return cached;

    const relatedRows = candidateRows(row);
    const jornadaRows = rowsByRootCardId.get(row.rootCardId) ?? [row];
    const relatedItems = candidateItems([...relatedRows, ...jornadaRows]);

    const demands = buildNr1FlowTree({ selected: row, rows: relatedRows, pesquisaItems: relatedItems }).demands;
    const current = currentFlowPhase(demands);

    // Status binário da jornada (considera filhos vs pai e a fase do COPSOQ vinculado).
    // Veja jornada-status.service.ts.
    const jornada = computeJornadaStatus(jornadaRows, relatedItems);

    const view: DashboardGlobalStatusView = {
      steps: [
        { key: `${row.id}-kickoff`, label: "Kick-off", semaforo: aggregateKickoffSemaforo(demands) },
        ...demands.map((demand) => ({
          key: `${row.id}-${demand.type}`,
          label: demand.label,
          semaforo: flowStatusToSemaforo(demand.status),
        })),
      ],
      currentPhaseLabel: current?.label ?? row.faseAtual,
      currentPhaseDays: current ? current.days : row.agingDias,
      statusJornada: jornada.status,
      statusJornadaMotivo: jornada.motivo,
    };

    cache.set(row.id, view);
    return view;
  }

  return resolve;
}

export type GlobalStatusResolver = ReturnType<typeof createGlobalStatusResolver>;
