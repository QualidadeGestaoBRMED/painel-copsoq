"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { DashboardBigNumbers } from "@/src/components/dashboard/dashboard-big-numbers";
import { DashboardDetailsModal } from "@/src/components/dashboard/dashboard-details-modal";
import { DashboardFilters } from "@/src/components/dashboard/dashboard-filters";
import { DashboardHeader } from "@/src/components/dashboard/dashboard-header";
import { DashboardTable } from "@/src/components/dashboard/dashboard-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import campos from "@/campos.json";
import { FIELD_IDS } from "@/src/core/constants/pipefy.constants";
import { fetchCardDetails as fetchCardDetailsRepo, fetchCardHistory as fetchCardHistoryRepo } from "@/src/core/repositories/pipefy.repository";
import { useDashboardCache } from "@/src/core/hooks/use-dashboard-cache";
import type { PesquisaSnapshot } from "@/src/core/hooks/use-dashboard-cache";
import { calculateBigNumbers } from "@/src/core/services/dashboard-metrics.service";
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

  const pesquisaSnapshotFiltrado = useMemo(() => {
    if (!pesquisaSnapshot) return null;
    const filteredParentIds = new Set(filteredRows.map((row) => row.id));
    const items = pesquisaSnapshot.items.filter((item) =>
      item.parentIds.length > 0 ? item.parentIds.some((id) => filteredParentIds.has(id)) : false,
    );
    return {
      total: items.length,
      porTipo: {
        AEP: items.filter((item) => item.tipo === "AEP").length,
        AET: items.filter((item) => item.tipo === "AET").length,
        PSICOSSOCIAL: items.filter((item) => item.tipo === "PSICOSSOCIAL").length,
      },
    };
  }, [pesquisaSnapshot, filteredRows]);

  const bigNumbers = useMemo(
    () => calculateBigNumbers(filteredRows, pesquisaSnapshotFiltrado),
    [filteredRows, pesquisaSnapshotFiltrado],
  );

  const fieldLabelById = useMemo(() => {
    const out: Record<string, string> = {};
    (campos as Array<Record<string, string>>).forEach((item) => {
      const id = item["Field  ID"];
      const label = item["Campos Únicos - Roadmap NR1"];
      if (id) out[id] = label || id;
    });
    return out;
  }, []);

  const configuredDebugFields = useMemo(() => {
    return Object.entries(FIELD_IDS).map(([metric, ids]) => ({
      metric,
      ids: [...ids],
    }));
  }, []);

  const resolvedDebugFields = useMemo(() => {
    const byMetric: Record<string, Record<string, number>> = {};
    filteredRows.forEach((row) => {
      row.debugFields.forEach((entry) => {
        const metric = entry.metric;
        const fieldId = entry.fieldId || "__sem_field_id__";
        if (!byMetric[metric]) byMetric[metric] = {};
        byMetric[metric][fieldId] = (byMetric[metric][fieldId] ?? 0) + 1;
      });
    });
    return Object.entries(byMetric).map(([metric, fields]) => ({
      metric,
      fields: Object.entries(fields).sort((a, b) => b[1] - a[1]),
    }));
  }, [filteredRows, pesquisaSnapshotFiltrado]);

  const chartAudit = useMemo(() => {
    const total = filteredRows.length;
    const getDebugEntry = (row: DashboardRow, metric: string) => row.debugFields.find((entry) => entry.metric === metric);

    const pesquisasAtivas = filteredRows.filter((row) => {
      const statusFilho = normalizeText(row.statusCopsoq);
      if (statusFilho.includes("em pesquisa") || statusFilho.includes("checklist")) return true;
      const statusCard = normalizeText(row.faseAtual);
      return statusCard.includes("em pesquisa") || statusCard.includes("checklist");
    });
    const quorumFieldResolved = filteredRows.filter((row) => Boolean(getDebugEntry(row, "Quórum")?.fieldId)).length;
    const quorumMissing = filteredRows.filter((row) => !getDebugEntry(row, "Quórum")?.fieldId).length;
    const semQuorumAtivo = pesquisasAtivas.filter((row) => row.quorumAtingido !== true).length;
    const pesquisasAtivasPorTipo = {
      AEP: pesquisasAtivas.filter((row) => row.tipoDemanda === "AEP").length,
      AET: pesquisasAtivas.filter((row) => row.tipoDemanda === "AET").length,
      PSICOSSOCIAL: pesquisasAtivas.filter((row) => row.tipoDemanda === "MAPEAMENTO PSIC.").length,
    };

    const comVisitaField = filteredRows.filter((row) => Boolean(getDebugEntry(row, "Visita Técnica")?.fieldId)).length;
    const semVisitaField = total - comVisitaField;

    const comDataSolicField = filteredRows.filter((row) => Boolean(getDebugEntry(row, "Data Solicitação")?.fieldId)).length;
    const comInicioFallback = filteredRows.filter(
      (row) => !getDebugEntry(row, "Data Solicitação")?.fieldId && Boolean(row.dataInicioFluxo),
    ).length;
    const semInicio = filteredRows.filter(
      (row) => !getDebugEntry(row, "Data Solicitação")?.fieldId && !row.dataInicioFluxo,
    ).length;
    const comFinalizacao = filteredRows.filter((row) => Boolean(row.dataFinalizacaoCliente)).length;
    const semFinalizacao = total - comFinalizacao;

    const tipoDemandaEntries = filteredRows.map((row) => getDebugEntry(row, "Tipo Demanda"));
    const tipoViaFieldId = tipoDemandaEntries.filter((entry) => Boolean(entry?.fieldId)).length;
    const tipoViaHeuristica = tipoDemandaEntries.filter((entry) => !entry?.fieldId).length;
    const tipoOutros = filteredRows.filter((row) => row.tipoDemanda === "OUTROS").length;

    return [
      {
        chart: "KPI: Pesquisas ativas",
        used: [
          pesquisaSnapshotFiltrado
            ? `consulta direta no pipe de pesquisa (fases: Em Pesquisa/Checklist)`
            : `statusCopsoq/faseAtual (Em Pesquisa/Checklist)`,
          `FIELD_IDS.quorum: ${FIELD_IDS.quorum.join(", ")}`,
        ],
        stats: [
          `cards filtrados: ${total}`,
          `pesquisas ativas: ${pesquisaSnapshotFiltrado?.total ?? pesquisasAtivas.length}`,
          `AEP: ${pesquisaSnapshotFiltrado?.porTipo.AEP ?? pesquisasAtivasPorTipo.AEP} | AET: ${pesquisaSnapshotFiltrado?.porTipo.AET ?? pesquisasAtivasPorTipo.AET} | PSICOSSOCIAL: ${pesquisaSnapshotFiltrado?.porTipo.PSICOSSOCIAL ?? pesquisasAtivasPorTipo.PSICOSSOCIAL}`,
          `sem quórum dentro das ativas: ${semQuorumAtivo}`,
          `quórum com field_id resolvido: ${quorumFieldResolved}`,
          `quórum sem field_id: ${quorumMissing}`,
        ],
      },
      {
        chart: "KPI: % Quórum em pesquisa ativa",
        used: [
          `statusCopsoq (mesma regra: Em Pesquisa/Checklist)`,
          `fallback: faseAtual do card (Em Pesquisa/Checklist)`,
          `FIELD_IDS.quorum: ${FIELD_IDS.quorum.join(", ")}`,
        ],
        stats: [
          `total em pesquisa ativa: ${pesquisasAtivas.length}`,
          `com quórum atingido: ${pesquisasAtivas.filter((row) => row.quorumAtingido === true).length}`,
        ],
      },
      {
        chart: "KPI: Cards aguardando visita externa",
        used: [
          `faseAtual (histórico de fases)`,
          `FIELD_IDS.visitaTecnica: ${FIELD_IDS.visitaTecnica.join(", ")}`,
        ],
        stats: [
          `visita técnica com field_id: ${comVisitaField}`,
          `visita técnica sem field_id: ${semVisitaField}`,
        ],
      },
      {
        chart: "Gráfico: Iniciados x Completos",
        used: [
          `início principal: dataInicioFluxo (primeiro firstTimeIn)`,
          `FIELD_IDS.dataSolicitacao: ${FIELD_IDS.dataSolicitacao.join(", ")}`,
          `fallback de início: dataSolicitacao`,
          `completos: dataFinalizacaoCliente (histórico de fases)`,
        ],
        stats: [
          `início via field_id: ${comDataSolicField}`,
          `início via fallback histórico: ${comInicioFallback}`,
          `sem data de início: ${semInicio}`,
          `com data de finalização: ${comFinalizacao}`,
          `sem data de finalização: ${semFinalizacao}`,
        ],
      },
      {
        chart: "Gráfico: Volume por Tipo de Demanda",
        used: [`FIELD_IDS.tipoDemanda: ${FIELD_IDS.tipoDemanda.join(", ")}`, `fallback: heurística por etiqueta/título`],
        stats: [
          `classificado via field_id: ${tipoViaFieldId}`,
          `classificado via heurística: ${tipoViaHeuristica}`,
          `classificado como OUTROS: ${tipoOutros}`,
        ],
      },
    ];
  }, [filteredRows]);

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

          <DashboardBigNumbers metrics={bigNumbers} />

          <Card>
            <CardHeader>
              <CardTitle>Debug de Field IDs (campos.json)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div>
                <p className="mb-2 font-medium text-foreground">Auditoria por KPI/Gráfico</p>
                <div className="space-y-3">
                  {chartAudit.map((item) => (
                    <div key={item.chart} className="rounded-md border border-border bg-muted/20 p-3">
                      <p className="font-medium text-foreground">{item.chart}</p>
                      <p className="mt-1 text-muted-foreground">Usa: {item.used.join(" | ")}</p>
                      <p className="mt-1 text-muted-foreground">Cobertura: {item.stats.join(" | ")}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 font-medium text-foreground">IDs configurados por métrica</p>
                <div className="space-y-2">
                  {configuredDebugFields.map((item) => (
                    <div key={item.metric}>
                      <p className="font-medium text-foreground">{item.metric}</p>
                      <p className="text-muted-foreground">
                        {item.ids
                          .map((id) => `${id}${fieldLabelById[id] ? ` (${fieldLabelById[id]})` : ""}`)
                          .join(" | ")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 font-medium text-foreground">IDs realmente resolvidos nos cards filtrados</p>
                <div className="space-y-2">
                  {resolvedDebugFields.map((item) => (
                    <div key={item.metric}>
                      <p className="font-medium text-foreground">{item.metric}</p>
                      <p className="text-muted-foreground">
                        {item.fields
                          .map(([id, qty]) =>
                            id === "__sem_field_id__"
                              ? `sem_field_id (${qty})`
                              : `${id}${fieldLabelById[id] ? ` (${fieldLabelById[id]})` : ""} (${qty})`,
                          )
                          .join(" | ")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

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
