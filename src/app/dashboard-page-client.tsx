"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { DashboardBigNumbers } from "@/src/components/dashboard/dashboard-big-numbers";
import { DashboardDetailsModal } from "@/src/components/dashboard/dashboard-details-modal";
import { DashboardFilters } from "@/src/components/dashboard/dashboard-filters";
import { DashboardHeader } from "@/src/components/dashboard/dashboard-header";
import { DashboardTable } from "@/src/components/dashboard/dashboard-table";
import { fetchCardDetails as fetchCardDetailsRepo, fetchCardHistory as fetchCardHistoryRepo } from "@/src/core/repositories/pipefy.repository";
import { useDashboardCache } from "@/src/core/hooks/use-dashboard-cache";
import type { PesquisaSnapshot } from "@/src/core/hooks/use-dashboard-cache";
import { calculateBigNumbers } from "@/src/core/services/dashboard-metrics.service";
import type { PesquisaMetricsSnapshot } from "@/src/core/services/dashboard-metrics.service";
import {
  buildAudit as buildAuditService,
  buildDashboardRow as buildDashboardRowService,
  formatDate,
  formatDays,
  normalizeText,
  semaforoClass,
} from "@/src/core/services/pipefy-row.service";
import { syncDashboardUseCase } from "@/src/core/use-cases/sync-dashboard.use-case";
import type { AuditData, ConnectionStatus, DashboardRow, TraceNode } from "@/src/types/dashboard";

export default function Home() {
  const runRef = useRef(0);
  const { getFreshCache, saveCache } = useDashboardCache();

  const [rows, setRows] = useState<DashboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialBootLoading, setInitialBootLoading] = useState(true);
  const [connection, setConnection] = useState<{ status: ConnectionStatus; message: string }>({
    status: "idle",
    message: "Sincronização inicial em andamento...",
  });

  const [squadFilter, setSquadFilter] = useState("todos");
  const [tierFilter, setTierFilter] = useState("todos");
  const [grupoEmpresaFilter, setGrupoEmpresaFilter] = useState("todos");
  const [responsavelFilter, setResponsavelFilter] = useState("todos");
  const [gestorFilter, setGestorFilter] = useState("todos");
  const [companySearch, setCompanySearch] = useState("");

  const [selected, setSelected] = useState<DashboardRow | null>(null);
  const [totals, setTotals] = useState({ scanned: 0, filtered: 0, detailed: 0 });
  const [, setCardErrors] = useState<Record<string, string>>({});
  const [auditByCard, setAuditByCard] = useState<Record<string, AuditData>>({});
  const [auditLoadingCardId, setAuditLoadingCardId] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [pesquisaSnapshot, setPesquisaSnapshot] = useState<PesquisaSnapshot | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setInitialBootLoading(false), 4000);
    return () => window.clearTimeout(timer);
  }, []);

  const squads = useMemo(() => {
    const uniq = new Set(rows.map((r) => r.squad).filter(Boolean) as string[]);
    return ["todos", ...Array.from(uniq).sort((a, b) => a.localeCompare(b))];
  }, [rows]);

  const tiers = useMemo(() => {
    const uniq = new Set(rows.map((r) => r.tier).filter(Boolean) as string[]);
    return ["todos", ...Array.from(uniq).sort((a, b) => a.localeCompare(b))];
  }, [rows]);

  const gruposEmpresa = useMemo(() => {
    const uniq = new Set(rows.map((r) => r.grupoEmpresa).filter(Boolean) as string[]);
    return ["todos", ...Array.from(uniq).sort((a, b) => a.localeCompare(b))];
  }, [rows]);

  const responsaveis = useMemo(() => {
    const uniq = new Set(rows.map((r) => r.responsavelElaboracao).filter(Boolean) as string[]);
    return ["todos", ...Array.from(uniq).sort((a, b) => a.localeCompare(b))];
  }, [rows]);

  const gestores = useMemo(() => {
    const uniq = new Set(rows.map((r) => r.gestorConta).filter(Boolean) as string[]);
    return ["todos", ...Array.from(uniq).sort((a, b) => a.localeCompare(b))];
  }, [rows]);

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

  const pesquisaSnapshotFiltrado = useMemo<PesquisaMetricsSnapshot | null>(() => {
    if (!pesquisaSnapshot) return null;
    if (pesquisaSnapshot.status !== "ready") {
      return {
        status: "degraded",
        total: 0,
        porTipo: { AEP: 0, AET: 0, PSICOSSOCIAL: 0 },
        quorumAtingido: 0,
        quorumTotal: 0,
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
    const activeItems = items.filter((item) => item.isAtiva);
    return {
      status: "ready",
      total: activeItems.length,
      porTipo: {
        AEP: activeItems.filter((item) => item.tipo === "AEP").length,
        AET: activeItems.filter((item) => item.tipo === "AET").length,
        PSICOSSOCIAL: activeItems.filter((item) => item.tipo === "PSICOSSOCIAL").length,
      },
      quorumAtingido: items.filter((item) => item.quorumAtingido === true).length,
      quorumTotal: items.length,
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

  const loadDashboard = useCallback(async (options?: { force?: boolean }) => {
    const forceSync = options?.force === true;

    if (!forceSync) {
      const cached = getFreshCache();
      if (cached) {
        setRows(cached.rows);
        setPesquisaSnapshot(cached.pesquisaSnapshot);
        setTotals(cached.totals);
        setCardErrors({});
        setAuditByCard({});
        setConnection({
          status: "connected",
          message: `Dados em cache local (${cached.ageLabel}). Clique em Sincronizar para atualizar.`,
        });
        setLoading(false);
        return;
      }
    }

    const runId = runRef.current + 1;
    runRef.current = runId;
    const collectedRows: DashboardRow[] = [];
    let collectedTotals = { scanned: 0, filtered: 0, detailed: 0 };
    let collectedPesquisaSnapshot: PesquisaSnapshot | null = null;
    let syncSucceeded = false;

    setRows([]);
    setCardErrors({});
    setAuditByCard({});
    setPesquisaSnapshot(null);
    setTotals({ scanned: 0, filtered: 0, detailed: 0 });
    setLoading(true);

    try {
      await syncDashboardUseCase({
        shouldStop: () => runRef.current !== runId,
        onConnection: (status, message) => {
          if (runRef.current !== runId) return;
          setConnection({ status, message });
        },
        onTotals: (nextTotals) => {
          if (runRef.current !== runId) return;
          collectedTotals = nextTotals;
          setTotals(nextTotals);
        },
        onRow: (row) => {
          if (runRef.current !== runId) return;
          collectedRows.push(row);
          setRows((prev) => [...prev, row]);
        },
        onCardError: (cardId, message) => {
          if (runRef.current !== runId) return;
          setCardErrors((prev) => ({ ...prev, [cardId]: message }));
        },
        onPesquisaSnapshot: (snapshot) => {
          if (runRef.current !== runId) return;
          collectedPesquisaSnapshot = snapshot;
          setPesquisaSnapshot(snapshot);
        },
      });
      syncSucceeded = true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Falha de conexão com a API do Pipefy. Tente novamente.";
      setConnection({
        status: "error",
        message: `Conexão instável: ${message}`,
      });
    } finally {
      if (runRef.current === runId) {
        setLoading(false);
        if (syncSucceeded) {
          saveCache({
            rows: collectedRows,
            totals: collectedTotals,
            pesquisaSnapshot: collectedPesquisaSnapshot,
          });
        }
      }
    }
  }, [getFreshCache, saveCache]);

  const reloadOneCard = useCallback(async (row: DashboardRow) => {
    try {
      const details = await fetchCardDetailsRepo(row.id);
      const rebuilt = buildDashboardRowService(
        { id: row.id, title: row.empresa, fields: [] },
        details,
      );
      setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, ...rebuilt } : item)));
      setCardErrors((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao recarregar card.";
      setCardErrors((prev) => ({ ...prev, [row.id]: message }));
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const selectedAudit = selected ? auditByCard[selected.id] : null;

  const traceNodes = useMemo<TraceNode[]>(() => {
    if (!selected) return [];

    const warns = (value: number | null, limit: number) => (value !== null && value > limit ? "warning" : "ok");

    return [
      {
        id: "root",
        level: 0,
        label: "Roadmap NR-01",
        value: `Lead time total: ${selected.leadTimeTotalDays} dias`,
        formula: "Hoje - primeiro firstTimeIn registrado",
        status: "neutral",
      },
      {
        id: "kickoff",
        parentId: "root",
        level: 1,
        label: "Kick-off",
        value: selected.tempoKickoffDias !== null ? `${selected.tempoKickoffDias} dias` : "-",
        formula: "Data de Solicitação -> Primeiro Movimento no Pipe",
        status: warns(selected.tempoKickoffDias, 3),
      },
      {
        id: "aep",
        parentId: "root",
        level: 1,
        label: "AEP",
        value: selected.relatorioAep ? "Concluído" : "Em andamento",
        formula: "Campo anexar_relat_rio_elaborado",
        status: selected.relatorioAep ? "ok" : "warning",
      },
      {
        id: "gate-copsoq",
        parentId: "aep",
        level: 2,
        label: "Gate de Liberação (Pesquisa COPSOQ)",
        value:
          selected.quorumAtingido === true
            ? "Liberado para avançar"
            : "Bloqueado: card pai permanece em Agendamento",
        formula: "Enquanto quorum_atingido != Sim, card pai pode permanecer em Agendamento",
        status: selected.quorumAtingido === true ? "ok" : "critical",
      },
      {
        id: "visita-planejada",
        parentId: "aep",
        level: 2,
        label: "Visita Externa (Planejamento)",
        value:
          selected.tempoParaAgendarVisitaDias !== null
            ? `${selected.tempoParaAgendarVisitaDias} dias`
            : "Sem data planejada",
        formula:
          selected.diaVisitaPlanejada
            ? "firstTimeIn da Triagem -> Campo Data da Visita Planejada"
            : "Fallback: firstTimeIn da Triagem -> firstTimeIn de Agendamento",
        status: warns(selected.tempoParaAgendarVisitaDias, 15),
      },
      {
        id: "visita-gap",
        parentId: "visita-planejada",
        level: 3,
        label: "Gap Agendamento -> Realização",
        value:
          selected.tempoEntreAgendamentoEVisitaDias !== null
            ? `${selected.tempoEntreAgendamentoEVisitaDias} dias`
            : "Sem realização",
        formula:
          selected.diaVisitaPlanejada && selected.visitaTecnica
            ? "Campo Data da Visita Planejada -> Campo Data de Realização"
            : "Fallback: Agendamento -> próxima fase registrada no histórico",
        status: warns(selected.tempoEntreAgendamentoEVisitaDias, 20),
      },
      {
        id: "pesquisa",
        parentId: "aep",
        level: 2,
        label: "Pesquisa",
        value:
          selected.quorumAtingido === true
            ? "Quórum atingido"
            : selected.quorumAtingido === false
              ? "Quórum pendente"
              : "Sem card filho",
        formula: "Campo quorum_atingido do card filho COPSOQ",
        status: selected.quorumAtingido === false ? "critical" : "ok",
      },
      {
        id: "aet",
        parentId: "gate-copsoq",
        level: 3,
        label: "AET/PGR",
        value: selected.operational.statusSaude,
        formula: "Regras de gargalo + aging atual",
        status: selected.operational.situacao === "TRAVADO" ? "critical" : "ok",
      },
    ];
  }, [selected]);

  const syncPercent =
    totals.filtered > 0 ? Math.min(100, Math.round((totals.detailed / totals.filtered) * 100)) : 0;
  const syncLabel = loading ? `Sincronizando ${syncPercent}%...` : "Sincronizar";
  const chartsLoading = loading && syncPercent < 100;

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
            connection={connection}
            loading={loading}
            syncLabel={syncLabel}
            onSync={() => {
              void loadDashboard({ force: true });
            }}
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

          <DashboardBigNumbers metrics={bigNumbers} loading={chartsLoading} />

          <DashboardTable
            rows={filteredRows}
            onOpenRow={openRow}
            semaforoClass={semaforoClass}
            formatDays={formatDays}
            formatDate={formatDate}
            normalizeText={normalizeText}
          />
        </div>
      </div>

      <DashboardDetailsModal
        selected={selected}
        onClose={() => setSelected(null)}
        selectedAudit={selectedAudit}
        auditLoadingCardId={auditLoadingCardId}
        auditError={auditError}
        formatDays={formatDays}
        renderTraceNodes={traceNodes}
      />
    </main>
  );
}
