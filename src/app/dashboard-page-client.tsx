"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { DashboardBigNumbers, type DashboardKpiPage } from "@/src/components/dashboard/dashboard-big-numbers";
import { DashboardDetailsModal } from "@/src/components/dashboard/dashboard-details-modal";
import { DashboardFilters } from "@/src/components/dashboard/dashboard-filters";
import { DashboardHeader } from "@/src/components/dashboard/dashboard-header";
import { DashboardTable, type DashboardGlobalStatusView } from "@/src/components/dashboard/dashboard-table";
import { DashboardChatSheet } from "@/src/components/chat/dashboard-chat-sheet";
import { useFilterOptions } from "@/src/core/hooks/use-filter-options";
import { fetchCardHistory as fetchCardHistoryRepo } from "@/src/core/repositories/pipefy.repository";
import { calculateBigNumbers } from "@/src/core/services/dashboard-metrics.service";
import type { PesquisaMetricsSnapshot } from "@/src/core/services/dashboard-metrics.service";
import { computeJornadaStatus } from "@/src/core/services/jornada-status.service";
import { buildAudit as buildAuditService, semaforoClass } from "@/src/core/services/pipefy-row.service";
import { formatDays } from "@/src/core/utils/dates";
import { normalizeText } from "@/src/core/utils/normalize";
import { saveDashboardReturnState, takeDashboardReturnState } from "@/src/lib/dashboard-return-state";
import { buildNr1FlowTree } from "@/src/core/services/nr1-flow.service";
import { syncDashboardUseCase } from "@/src/core/use-cases/sync-dashboard.use-case";
import type {
  AuditData,
  ConnectionStatus,
  DashboardRow,
  DashboardSyncState,
  FlowStageStatus,
  Nr1FlowDemand,
  PesquisaSnapshotPayload,
} from "@/src/types/dashboard";

type DashboardTotals = { scanned: number; filtered: number; detailed: number };
type PesquisaSnapshot = PesquisaSnapshotPayload;

declare global {
  interface Window {
    forcarAtualizacaoDashboard?: () => void;
    forcarPrimeiroSyncDashboard?: () => void;
  }
}

// Snapshot completo salvo no banco. Ele evita uma varredura pesada no Pipefy a cada abertura do painel.
type PersistedDashboardCache = {
  rows: DashboardRow[];
  totals: DashboardTotals;
  pesquisaSnapshot: PesquisaSnapshot | null;
  syncState?: DashboardSyncState | null;
  updatedAt: string;
};

const normalizedTags = (row: DashboardRow) =>
  (row.etiqueta ?? "").split(/[;,|]/).map((tag) => normalizeText(tag));

const isNr1RootTag = (row: DashboardRow) => normalizedTags(row).some((tag) => tag === "nr1");
const isNr1JourneyTag = (row: DashboardRow) =>
  normalizedTags(row).some((tag) => tag === "nr1" || tag.startsWith("nr1 "));

function normalizeCompanyDisplayName(value: string) {
  return value.replace(/\s+\(([^()]+)\)\s+\(\1\)\s*$/i, " ($1)").trim();
}

function normalizeRowDisplay(row: DashboardRow): DashboardRow {
  return {
    ...row,
    empresa: normalizeCompanyDisplayName(row.empresa),
  };
}

function uniqueRowsByRootCard(rows: DashboardRow[]) {
  const rowsByRootCard = new Map<string, DashboardRow>();
  rows.forEach((row) => {
    const key = row.rootCardId || row.id;
    const current = rowsByRootCard.get(key);
    if (!current || tableRepresentativeScore(row) > tableRepresentativeScore(current)) {
      rowsByRootCard.set(key, row);
    }
  });
  return Array.from(rowsByRootCard.values());
}

function tableRepresentativeScore(row: DashboardRow) {
  const normalizedPhase = normalizeText(row.faseAtual);
  const isRelationOnlyPhase = normalizedPhase === "start form" || normalizedPhase === "ativo";
  let score = 0;

  if (row.id === row.rootCardId) score += 1000;
  if (isNr1RootTag(row)) score += 200;
  if (row.tipoDemanda !== "OUTROS") score += 60;
  if (row.relatedCopsoqCardIds.length > 0) score += 30;
  if (!isRelationOnlyPhase) score += 20;

  return score;
}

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
      return {
        label: `${demand.label} - ${roadmapStage.label}`,
        days: roadmapStage.days,
      };
    }

    const copsoqStage = demand.copsoqStages.find((stage) => stage.status === "current");
    if (copsoqStage) {
      return {
        label: `${demand.label} - Pesquisa COPSOQ / ${copsoqStage.label}`,
        days: copsoqStage.days,
      };
    }
  }

  if (demands.length > 0 && demands.every((demand) => demand.status === "done")) {
    return { label: "Concluído", days: null };
  }

  return null;
}

function buildTableGlobalStatusView({
  row,
  rows,
  pesquisaItems,
}: {
  row: DashboardRow;
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshot["items"];
}): DashboardGlobalStatusView {
  const tree = buildNr1FlowTree({
    selected: row,
    rows,
    pesquisaItems,
  });
  const demands = tree.demands;
  const current = currentFlowPhase(demands);

  // Status binário da jornada (considera filhos vs pai e a fase do COPSOQ vinculado).
  // Veja jornada-status.service.ts.
  const jornadaRows = rows.filter((r) => r.rootCardId === row.rootCardId);
  const jornada = computeJornadaStatus(jornadaRows, pesquisaItems);

  return {
    steps: [
      {
        key: `${row.id}-kickoff`,
        label: "Kick-off",
        semaforo: aggregateKickoffSemaforo(demands),
      },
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
}

// Lê a última fotografia consolidada do dashboard no Neon.
async function fetchPersistedDashboardCache() {
  const response = await fetch("/api/dashboard-cache", { cache: "no-store" });
  if (!response.ok) return null;
  const payload = (await response.json()) as { hit?: boolean; cache?: PersistedDashboardCache | null };
  return payload.hit ? (payload.cache ?? null) : null;
}

// Só o carimbo de tempo do snapshot: bytes contra megabytes. Serve para decidir
// se vale reler a fotografia inteira quando já temos uma em memória.
async function fetchPersistedDashboardUpdatedAt() {
  const response = await fetch("/api/dashboard-cache?meta=1", { cache: "no-store" });
  if (!response.ok) return null;
  const payload = (await response.json()) as { updatedAt?: string | null };
  return payload.updatedAt ?? null;
}

// Fotografia viva do painel guardada no módulo, fora do React.
//
// Sair para /participantes (ou qualquer rota interna) desmonta a página e o
// React joga fora rows, snapshot e auditoria — mas o JS da aba continua o
// mesmo. Sem este cache, voltar refaz o GET /api/dashboard-cache inteiro, que
// hoje são ~5 MB de JSON vindos do Neon (medido: 3 s com o banco quente, mais
// de 10 s quando ele está frio) antes de o painel desenhar qualquer coisa.
// Com ele, voltar é instantâneo e a rede só é usada para conferir o carimbo do
// snapshot.
type DashboardMemoryCache = {
  rows: DashboardRow[];
  totals: DashboardTotals;
  pesquisaSnapshot: PesquisaSnapshot | null;
  lastUpdatedAt: string | null;
  syncState: DashboardSyncState | null;
  auditByCard: Record<string, AuditData>;
};

let dashboardMemoryCache: DashboardMemoryCache | null = null;

// Persiste uma fotografia nova depois que o sync com Pipefy termina sem erro.
async function savePersistedDashboardCache(payload: {
  rows: DashboardRow[];
  totals: DashboardTotals;
  pesquisaSnapshot: PesquisaSnapshot | null;
  syncState?: DashboardSyncState | null;
}) {
  const response = await fetch("/api/dashboard-cache", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorPayload?.error ?? `Falha ao salvar snapshot (${response.status}).`);
  }
}

// Reserva a atualização automática para uma única sessão. Isso reduz corrida entre abas e ajuda contra 429.
async function claimPersistedDashboardRefresh() {
  const response = await fetch("/api/dashboard-cache/refresh-lock", {
    method: "POST",
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return false;
  const payload = (await response.json()) as { claimed?: boolean };
  return payload.claimed === true;
}

export default function Home() {
  // Fotografia da navegação anterior nesta aba, se houver. Lida uma única vez,
  // no primeiro render: em carga completa da página o módulo é novo e isto é
  // null (igual ao que o servidor renderizou); em navegação interna não há SSR
  // do client component, então não há hidratação para divergir.
  const [hydratedCache] = useState(() => dashboardMemoryCache);

  // runRef cancela callbacks antigos quando uma nova carga começa.
  const runRef = useRef(0);
  const syncStateRef = useRef<DashboardSyncState | null>(hydratedCache?.syncState ?? null);
  // Card que o snapshot de volta pediu para reabrir; só dá para atender depois
  // que as linhas chegam, porque o modal trabalha com a row inteira.
  const pendingSelectionRef = useRef<string | null>(null);

  // Dados principais já prontos para tabela, KPIs e modal.
  const [rows, setRows] = useState<DashboardRow[]>(() => hydratedCache?.rows ?? []);
  const rowsRef = useRef<DashboardRow[]>([]);
  const [loading, setLoading] = useState(!hydratedCache);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(hydratedCache?.lastUpdatedAt ?? null);
  const [initialBootLoading, setInitialBootLoading] = useState(!hydratedCache);
  const [, setConnection] = useState<{ status: ConnectionStatus; message: string }>({
    status: "idle",
    message: "Carregando dados do painel...",
  });

  // Filtros visuais. Eles não mudam o snapshot salvo; só recortam a leitura na tela.
  const [squadFilter, setSquadFilter] = useState("todos");
  const [tierFilter, setTierFilter] = useState("todos");
  const [grupoEmpresaFilter, setGrupoEmpresaFilter] = useState("todos");
  const [responsavelFilter, setResponsavelFilter] = useState("todos");
  const [gestorFilter, setGestorFilter] = useState("todos");
  const [companySearch, setCompanySearch] = useState("");

  // Estado do modal e da auditoria sob demanda.
  const [selected, setSelected] = useState<DashboardRow | null>(null);
  const [totals, setTotals] = useState(() => hydratedCache?.totals ?? { scanned: 0, filtered: 0, detailed: 0 });
  const [auditByCard, setAuditByCard] = useState<Record<string, AuditData>>(
    () => hydratedCache?.auditByCard ?? {},
  );
  const [auditLoadingCardId, setAuditLoadingCardId] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [pesquisaSnapshot, setPesquisaSnapshot] = useState<PesquisaSnapshot | null>(
    () => hydratedCache?.pesquisaSnapshot ?? null,
  );
  const [kpiPage, setKpiPage] = useState<DashboardKpiPage>("empresa");
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  // Mantém a splash só no boot inicial; depois o painel atualiza sem bloquear a tela inteira.
  useEffect(() => {
    const timer = window.setTimeout(() => setInitialBootLoading(false), 4000);
    return () => window.clearTimeout(timer);
  }, []);

  // Voltando de uma rota interna (/participantes): recompõe filtros, KPI e o
  // modal que estava aberto. Sai da splash na hora — quem volta não está
  // bootando o painel, e a splash cobriria justamente o modal restaurado.
  useEffect(() => {
    const returning = takeDashboardReturnState();
    if (!returning) return;
    setCompanySearch(returning.companySearch);
    setSquadFilter(returning.squadFilter);
    setTierFilter(returning.tierFilter);
    setGrupoEmpresaFilter(returning.grupoEmpresaFilter);
    setResponsavelFilter(returning.responsavelFilter);
    setGestorFilter(returning.gestorFilter);
    setKpiPage(returning.kpiPage);
    pendingSelectionRef.current = returning.cardId;
    setInitialBootLoading(false);
  }, []);

  // Opções de filtro derivadas dos dados carregados.
  const { squads, tiers, gruposEmpresa, responsaveis, gestores } = useFilterOptions(rows);

  // Recorte principal da tabela. Os KPIs acompanham este mesmo recorte para manter leitura consistente.
  const filteredRows = useMemo(() => {
    return rows
      .filter((r) =>
        companySearch.trim() === "" ? true : normalizeText(r.empresa).includes(normalizeText(companySearch)),
      )
      .filter((r) => (squadFilter === "todos" ? true : r.squad === squadFilter))
      .filter((r) => (tierFilter === "todos" ? true : r.tier === tierFilter))
      .filter((r) => (grupoEmpresaFilter === "todos" ? true : (r.grupoEmpresa ?? "").trim() === grupoEmpresaFilter))
      .filter((r) =>
        responsavelFilter === "todos" ? true : (r.responsavelElaboracao ?? "").trim() === responsavelFilter,
      )
      .filter((r) => (gestorFilter === "todos" ? true : (r.gestorConta ?? "").trim() === gestorFilter))
      .sort((a, b) => b.leadTimeTotalDays - a.leadTimeTotalDays);
  }, [rows, companySearch, squadFilter, tierFilter, grupoEmpresaFilter, responsavelFilter, gestorFilter]);

  const tableRows = useMemo(() => uniqueRowsByRootCard(filteredRows.filter(isNr1JourneyTag)), [filteredRows]);

  // Quando há filtro ativo, também recortamos o snapshot COPSOQ para não misturar pesquisas fora do contexto.
  const hasPesquisaScopeFilter = useMemo(() => {
    return (
      companySearch.trim() !== "" ||
      squadFilter !== "todos" ||
      tierFilter !== "todos" ||
      grupoEmpresaFilter !== "todos" ||
      responsavelFilter !== "todos" ||
      gestorFilter !== "todos"
    );
  }, [companySearch, squadFilter, tierFilter, grupoEmpresaFilter, responsavelFilter, gestorFilter]);

  const filteredParentIds = useMemo(() => new Set(filteredRows.map((row) => row.id)), [filteredRows]);

  // Transforma o snapshot técnico do COPSOQ em métricas filtradas para os cards de KPI.
  const pesquisaSnapshotFiltrado = useMemo<PesquisaMetricsSnapshot | null>(() => {
    if (!pesquisaSnapshot) return null;
    if (pesquisaSnapshot.status !== "ready") {
      return {
        status: "degraded",
        total: 0,
        porTipo: { AEP: 0, AET: 0, PSICOSSOCIAL: 0 },
        laudosEmElaboracaoTotal: 0,
        laudosEmElaboracaoPorTipo: { AEP: 0, AET: 0, PSICOSSOCIAL: 0 },
        quorumAtingido: 0,
        quorumTotal: 0,
        tmLaudoCopsoqDias: null,
        items: [],
      };
    }

    const normalizedCompanySearch = normalizeText(companySearch);
    const equalsFilterValue = (value: string | null, filterValue: string) =>
      filterValue === "todos" ? true : normalizeText(value) === normalizeText(filterValue);
    const empresaMatchesFilteredRows = (empresa: string | null) => {
      const target = normalizeText(empresa);
      if (!target) return false;
      return filteredRows.some((row) => {
        const rowEmpresa = normalizeText(row.empresa);
        return rowEmpresa.includes(target) || target.includes(rowEmpresa);
      });
    };
    const matchesPesquisaFilterFromMeta = (item: PesquisaSnapshot["items"][number]) => {
      const companyMatches =
        normalizedCompanySearch === "" ? true : normalizeText(item.empresa).includes(normalizedCompanySearch);
      if (!companyMatches) return false;
      if (!equalsFilterValue(item.squad, squadFilter)) return false;
      if (!equalsFilterValue(item.tier, tierFilter)) return false;
      if (!equalsFilterValue(item.grupoEmpresa, grupoEmpresaFilter)) return false;
      if (!equalsFilterValue(item.responsavelElaboracao, responsavelFilter)) return false;
      if (!equalsFilterValue(item.gestorConta, gestorFilter)) return false;
      return true;
    };

    const items = hasPesquisaScopeFilter
      ? pesquisaSnapshot.items.filter((item) => {
          const hasParentInScope = item.parentIds.some((id) => filteredParentIds.has(id));
          if (hasParentInScope) return true;
          if (matchesPesquisaFilterFromMeta(item)) return true;
          return empresaMatchesFilteredRows(item.empresa);
        })
      : pesquisaSnapshot.items;
    const activeItems = items.filter((item) => item.isColetaAtiva ?? item.isAtiva);
    const laudoItems = items.filter((item) => item.isLaudoEmElaboracao);
    return {
      status: "ready",
      total: activeItems.length,
      porTipo: {
        AEP: activeItems.filter((item) => item.tipo === "AEP").length,
        AET: activeItems.filter((item) => item.tipo === "AET").length,
        PSICOSSOCIAL: activeItems.filter((item) => item.tipo === "PSICOSSOCIAL").length,
      },
      laudosEmElaboracaoTotal: laudoItems.length,
      laudosEmElaboracaoPorTipo: {
        AEP: laudoItems.filter((item) => item.tipo === "AEP").length,
        AET: laudoItems.filter((item) => item.tipo === "AET").length,
        PSICOSSOCIAL: laudoItems.filter((item) => item.tipo === "PSICOSSOCIAL").length,
      },
      quorumAtingido: items.filter((item) => item.quorumAtingido === true).length,
      quorumTotal: items.length,
      tmLaudoCopsoqDias:
        items.filter((item) => item.tmLaudoCopsoqDias !== null).length > 0
          ? Math.round(
              items
                .map((item) => item.tmLaudoCopsoqDias)
                .filter((value): value is number => typeof value === "number")
                .reduce((acc, value) => acc + value, 0) /
                items.filter((item) => item.tmLaudoCopsoqDias !== null).length,
            )
          : null,
      items,
    };
  }, [
    pesquisaSnapshot,
    hasPesquisaScopeFilter,
    filteredParentIds,
    companySearch,
    squadFilter,
    tierFilter,
    grupoEmpresaFilter,
    responsavelFilter,
    gestorFilter,
  ]);

  const bigNumbers = useMemo(
    () => calculateBigNumbers(filteredRows, pesquisaSnapshotFiltrado),
    [filteredRows, pesquisaSnapshotFiltrado],
  );

  const tableGlobalStatusByRowId = useMemo(() => {
    return tableRows.reduce<Record<string, DashboardGlobalStatusView>>((acc, row) => {
      acc[row.id] = buildTableGlobalStatusView({
        row,
        rows: filteredRows,
        pesquisaItems: pesquisaSnapshotFiltrado?.items ?? [],
      });
      return acc;
    }, {});
  }, [tableRows, filteredRows, pesquisaSnapshotFiltrado]);

  // Histórico de fase é caro, então só buscamos quando o usuário abre uma empresa no modal.
  const loadCardAudit = useCallback(
    async (cardId: string, diaVisitaPlanejada?: string | null) => {
      if (auditByCard[cardId]) return;

      setAuditLoadingCardId(cardId);
      setAuditError(null);
      try {
        const historyResult = await fetchCardHistoryRepo(cardId);
        const audit = buildAuditService(historyResult?.phases_history ?? [], diaVisitaPlanejada);
        setAuditByCard((prev) => ({ ...prev, [cardId]: audit }));
      } catch (error) {
        setAuditError(error instanceof Error ? error.message : "Falha ao carregar histórico do card.");
      } finally {
        setAuditLoadingCardId(null);
      }
    },
    [auditByCard],
  );

  const openRow = useCallback(
    (row: DashboardRow) => {
      setSelected(row);
      void loadCardAudit(row.id, row.diaVisitaPlanejada);
    },
    [loadCardAudit],
  );

  // Segunda metade da restauração: assim que as linhas carregam, reabre o card.
  // Se ele não estiver mais no snapshot do painel, desiste em silêncio em vez de
  // ficar tentando a cada carga.
  useEffect(() => {
    const pending = pendingSelectionRef.current;
    if (!pending || loading) return;
    pendingSelectionRef.current = null;
    const row = rows.find((item) => item.id === pending);
    if (row) openRow(row);
  }, [rows, loading, openRow]);

  // Aplica na tela uma fotografia lida do banco. `keepAudit` existe para a
  // revalidação silenciosa: o histórico de fase é buscado card a card no Pipefy
  // e não precisa ser descartado só porque o snapshot foi reescrito.
  const applyPersistedCache = useCallback(
    (persisted: PersistedDashboardCache, { keepAudit = false }: { keepAudit?: boolean } = {}) => {
      setRows(persisted.rows.map(normalizeRowDisplay));
      setPesquisaSnapshot(persisted.pesquisaSnapshot);
      setTotals(persisted.totals);
      if (!keepAudit) setAuditByCard({});
      syncStateRef.current = persisted.syncState ?? null;
      setLastUpdatedAt(persisted.updatedAt);
    },
    [],
  );

  // Fluxo de carga: banco primeiro, cache local como contingência, Pipefy só quando precisa atualizar.
  const loadDashboard = useCallback(async (options?: { force?: boolean; background?: boolean; ignoreLock?: boolean; forceArchiveSeed?: boolean }) => {
    const forceSync = options?.force === true;
    const backgroundSync = options?.background === true;
    const ignoreLock = options?.ignoreLock === true;
    const forceArchiveSeed = options?.forceArchiveSeed === true;
    const persistedAtSyncStart = forceSync ? await fetchPersistedDashboardCache().catch(() => null) : null;

    // Abertura normal: usa Neon como fonte compartilhada entre usuários/sessões.
    if (!forceSync) {
      const persisted = await fetchPersistedDashboardCache().catch(() => null);
      if (persisted) {
        applyPersistedCache(persisted);
        setConnection({ status: "connected", message: "Dados carregados do banco." });
        setLoading(false);
        return;
      }
    }

    const runId = runRef.current + 1;
    runRef.current = runId;

    // Em background, só uma sessão deve bater no Pipefy. As demais seguem com o snapshot salvo.
    if (backgroundSync && !ignoreLock) {
      const claimed = await claimPersistedDashboardRefresh();
      if (!claimed) {
        const persisted = await fetchPersistedDashboardCache().catch(() => null);
        if (persisted) applyPersistedCache(persisted, { keepAudit: true });
        setLoading(false);
        setConnection({
          status: "degraded",
          message: "Outra sessão já está atualizando. Mantendo último snapshot salvo.",
        });
        return;
      }
    }

    const collectedRows: DashboardRow[] = [];
    let collectedTotals = { scanned: 0, filtered: 0, detailed: 0 };
    let collectedPesquisaSnapshot: PesquisaSnapshot | null = null;
    let collectedSyncState: DashboardSyncState | null = syncStateRef.current;
    let syncSucceeded = false;

    // Carga manual/inicial limpa a tela; atualização de fundo preserva a tela até terminar.
    if (!backgroundSync) {
      setRows([]);
      setAuditByCard({});
      setPesquisaSnapshot(null);
      setTotals({ scanned: 0, filtered: 0, detailed: 0 });
    }
    setLoading(true);
    if (backgroundSync) {
      setConnection({
        status: "degraded",
        message: "Atualizando dados em segundo plano...",
      });
    }

    try {
      const knownRoadmapCardIds = Array.from(
        new Set(
          [
            ...rowsRef.current,
            ...(persistedAtSyncStart?.rows ?? []),
          ].flatMap((row) => [row.rootCardId, row.executionCardId]).filter(Boolean),
        ),
      );
      await syncDashboardUseCase({
        shouldStop: () => runRef.current !== runId,
        onConnection: (status, message) => {
          if (runRef.current !== runId) return;
          setConnection({ status, message });
        },
        onTotals: (nextTotals) => {
          if (runRef.current !== runId) return;
          collectedTotals = nextTotals;
          if (!backgroundSync) setTotals(nextTotals);
        },
        onRow: (row) => {
          if (runRef.current !== runId) return;
          const normalizedRow = normalizeRowDisplay(row);
          collectedRows.push(normalizedRow);
          if (!backgroundSync) setRows((prev) => [...prev, normalizedRow]);
        },
        onCardError: (cardId, message) => {
          console.warn(`[dashboard-sync] card ${cardId}: ${message}`);
        },
        onPesquisaSnapshot: (snapshot) => {
          if (runRef.current !== runId) return;
          collectedPesquisaSnapshot = snapshot;
          if (!backgroundSync) setPesquisaSnapshot(snapshot);
        },
        onSyncState: (state) => {
          if (runRef.current !== runId) return;
          collectedSyncState = state;
        },
        previousSyncState: syncStateRef.current ?? persistedAtSyncStart?.syncState ?? null,
        knownRoadmapCardIds,
        forceArchiveSeed,
      });
      syncSucceeded = true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Falha de conexão com a API do Pipefy. Tente novamente.";
      setConnection({
        status: backgroundSync ? "degraded" : "error",
        message: backgroundSync
          ? `Última tentativa automática falhou: ${message}`
          : `Conexão instável: ${message}`,
      });
    } finally {
      if (runRef.current === runId) {
        setLoading(false);
        if (syncSucceeded) {
          const updatedAt = new Date().toISOString();
          // Só publicamos o snapshot novo depois da sincronização inteira concluir.
          const payload = {
            rows: collectedRows,
            totals: collectedTotals,
            pesquisaSnapshot: collectedPesquisaSnapshot,
            syncState: collectedSyncState,
          };
          setRows(collectedRows);
          setTotals(collectedTotals);
          setPesquisaSnapshot(collectedPesquisaSnapshot);
          setAuditByCard({});
          syncStateRef.current = collectedSyncState;
          setLastUpdatedAt(updatedAt);
          setConnection({
            status: "connected",
            message: backgroundSync ? "Atualização automática concluída." : "Dados atualizados com sucesso.",
          });
          void savePersistedDashboardCache(payload).catch((error) => {
            console.error("[dashboard-cache] falha ao salvar snapshot", error);
            setConnection({
              status: "degraded",
              message: error instanceof Error ? error.message : "Falha ao salvar snapshot no banco.",
            });
          });
        }
      }
    }
  }, [applyPersistedCache]);

  // Volta de rota interna: já temos a fotografia em memória, então só o carimbo
  // do snapshot é conferido. Igual ao que está na tela → nada a fazer, nenhum
  // megabyte a mais. Diferente → recarrega em silêncio, sem apagar a tela.
  const revalidatePersistedSnapshot = useCallback(async () => {
    const updatedAt = await fetchPersistedDashboardUpdatedAt().catch(() => null);
    if (!updatedAt || updatedAt === hydratedCache?.lastUpdatedAt) return;
    const persisted = await fetchPersistedDashboardCache().catch(() => null);
    if (persisted) applyPersistedCache(persisted, { keepAudit: true });
  }, [applyPersistedCache, hydratedCache]);

  // Primeira carga da página.
  useEffect(() => {
    if (hydratedCache) {
      void revalidatePersistedSnapshot();
      return;
    }
    void loadDashboard();
  }, [hydratedCache, loadDashboard, revalidatePersistedSnapshot]);

  // Espelha a tela no cache de módulo, para a próxima montagem nesta aba não
  // precisar de rede. Tela vazia não vira fotografia.
  useEffect(() => {
    if (rows.length === 0) return;
    dashboardMemoryCache = {
      rows,
      totals,
      pesquisaSnapshot,
      lastUpdatedAt,
      syncState: syncStateRef.current,
      auditByCard,
    };
  }, [rows, totals, pesquisaSnapshot, lastUpdatedAt, auditByCard]);

  // Atalho operacional para forçar o refresh incremental pelo console sem apagar snapshot.
  useEffect(() => {
    window.forcarAtualizacaoDashboard = () => {
      void loadDashboard({ force: true, background: true, ignoreLock: true });
    };
    window.forcarPrimeiroSyncDashboard = () => {
      void loadDashboard({ force: true, background: true, ignoreLock: true, forceArchiveSeed: true });
    };

    return () => {
      delete window.forcarAtualizacaoDashboard;
      delete window.forcarPrimeiroSyncDashboard;
    };
  }, [loadDashboard]);

  // Dados complementares do modal: auditoria do card e árvore Roadmap + COPSOQ.
  const selectedAudit = selected ? auditByCard[selected.id] : null;
  const selectedFlowTree = useMemo(() => {
    if (!selected) return null;
    return buildNr1FlowTree({
      selected,
      rows: filteredRows,
      pesquisaItems: pesquisaSnapshotFiltrado?.items ?? [],
    });
  }, [selected, filteredRows, pesquisaSnapshotFiltrado]);
  const selectedGlobalStatus = selected ? tableGlobalStatusByRowId[selected.id] : null;

  const syncPercent =
    totals.filtered > 0 ? Math.min(100, Math.round((totals.detailed / totals.filtered) * 100)) : 0;
  const chartsLoading = loading && syncPercent < 100;

  // Renderização: header com última atualização, filtros, KPIs, tabela e modal de rastreabilidade.
  return (
    <main className="min-h-screen bg-background">
      {initialBootLoading ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-background">
          <img
            src="/marca-vertical-cor.png"
            alt="BR MED"
            className="h-40 w-auto animate-pulse [animation-duration:3.2s] [animation-timing-function:ease-in-out] sm:h-44"
          />
        </div>
      ) : null}

      <div className="container py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4">
          <DashboardHeader
            lastUpdatedAt={lastUpdatedAt}
            onOpenChat={() => setChatOpen(true)}
          />

          <DashboardFilters
            companySearch={companySearch}
            onCompanySearch={setCompanySearch}
            grupoEmpresaFilter={grupoEmpresaFilter}
            onGrupoEmpresaFilter={setGrupoEmpresaFilter}
            gruposEmpresa={gruposEmpresa}
            squadFilter={squadFilter}
            onSquadFilter={setSquadFilter}
            squads={squads}
            responsavelFilter={responsavelFilter}
            onResponsavelFilter={setResponsavelFilter}
            responsaveis={responsaveis}
            gestorFilter={gestorFilter}
            onGestorFilter={setGestorFilter}
            gestores={gestores}
            tierFilter={tierFilter}
            onTierFilter={setTierFilter}
            tiers={tiers}
          />

          <DashboardBigNumbers
            metrics={bigNumbers}
            loading={chartsLoading}
            page={kpiPage}
            onPageChange={setKpiPage}
          />

          {kpiPage === "original" ? (
            <DashboardTable
              rows={tableRows}
              onOpenRow={openRow}
              semaforoClass={semaforoClass}
              formatDays={formatDays}
              normalizeText={normalizeText}
              globalStatusByRowId={tableGlobalStatusByRowId}
            />
          ) : null}
        </div>
      </div>

      <DashboardDetailsModal
        selected={selected}
        onClose={() => setSelected(null)}
        selectedAudit={selectedAudit}
        auditLoadingCardId={auditLoadingCardId}
        auditError={auditError}
        formatDays={formatDays}
        flowTree={selectedFlowTree}
        jornadaStatus={selectedGlobalStatus}
        pesquisaItems={pesquisaSnapshotFiltrado?.items ?? pesquisaSnapshot?.items ?? []}
        onLeaveToParticipantes={() =>
          saveDashboardReturnState({
            cardId: selected?.id ?? null,
            kpiPage,
            companySearch,
            squadFilter,
            tierFilter,
            grupoEmpresaFilter,
            responsavelFilter,
            gestorFilter,
          })
        }
      />

      <DashboardChatSheet
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        filteredRows={filteredRows}
        pesquisaSnapshot={pesquisaSnapshotFiltrado}
        bigNumbers={bigNumbers}
        allRows={rows}
        pesquisaSnapshotCompleto={pesquisaSnapshot}
        snapshotAtualizadoEm={lastUpdatedAt}
      />
    </main>
  );
}
