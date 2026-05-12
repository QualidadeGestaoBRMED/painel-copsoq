"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import { cn } from "@/src/lib/utils";
import type { DashboardRow } from "@/src/types/dashboard";

type JornadaStatusValue = "Atrasado" | "Em dia";

// SLAs do projeto NR-01, em dias úteis. Fonte única: src/core/constants/pipefy.constants.ts.
const SLA_REFERENCIA: Array<{ etapa: string; dias: string }> = [
  { etapa: "Agendamento de visita externa", dias: `${NR1_SLA_DAYS.visita} dias úteis` },
  { etapa: "Agendamento AET fora do RJ", dias: `${NR1_SLA_DAYS.agendamentoAetForaRj} dias úteis` },
  { etapa: "COPSOQ — coleta/quórum", dias: `${NR1_SLA_DAYS.copsoqResposta} dias úteis` },
  { etapa: "Elaboração do laudo (AEP/AET)", dias: `${NR1_SLA_DAYS.elaboracao} dias úteis` },
  { etapa: "Apresentação ao cliente", dias: `${NR1_SLA_DAYS.apresentacao} dias úteis` },
  { etapa: "Aprovação cliente", dias: `${NR1_SLA_DAYS.aprovacaoCliente} dias úteis` },
  { etapa: "PGR — elaboração", dias: `${NR1_SLA_DAYS.pgrElaboracao} dias úteis` },
  { etapa: "PGR — apresentação", dias: `${NR1_SLA_DAYS.pgrApresentacao} dia útil` },
];

type PrazoSort = "none" | "atrasoFirst" | "noPrazoFirst";

// Score menor = mais crítico. Usa o status já calculado da jornada (que considera
// filhos vs pai). Fallback pra critérios da row quando o globalStatus não existir.
function statusPriority(
  row: DashboardRow,
  globalStatus: DashboardGlobalStatusView | undefined,
): number {
  if (globalStatus) {
    return globalStatus.statusJornada === "Atrasado" ? 0 : 1;
  }
  // Fallback: avalia só a row se faltou globalStatus (raro).
  if (row.aepAtrasado) return 0;
  if (row.operational.situacao === "TRAVADO") return 0;
  return 1;
}

function nextPrazoSort(current: PrazoSort): PrazoSort {
  if (current === "none") return "atrasoFirst";
  if (current === "atrasoFirst") return "noPrazoFirst";
  return "none";
}

type DashboardGlobalStatusItem = {
  key: string;
  label: string;
  semaforo: DashboardRow["operational"]["stepper"][number]["semaforo"];
};

export type DashboardGlobalStatusView = {
  steps: DashboardGlobalStatusItem[];
  currentPhaseLabel: string | null;
  currentPhaseDays: number | null;
  // Status binário da jornada (considera filhos quando existem; pai parado em
  // agendamento enquanto filho corre não conta como atraso).
  statusJornada: JornadaStatusValue;
  statusJornadaMotivo: string;
};

type Props = {
  rows: DashboardRow[];
  onOpenRow: (row: DashboardRow) => void;
  semaforoClass: (color: DashboardRow["operational"]["stepper"][number]["semaforo"]) => string;
  formatDays: (value: number | null) => string;
  normalizeText: (value: string | null | undefined) => string;
  globalStatusByRowId?: Record<string, DashboardGlobalStatusView>;
};

export function DashboardTable({
  rows,
  onOpenRow,
  semaforoClass,
  formatDays,
  normalizeText,
  globalStatusByRowId = {},
}: Props) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [prazoSort, setPrazoSort] = useState<PrazoSort>("none");

  useEffect(() => {
    setCurrentPage(1);
  }, [rows.length, pageSize, prazoSort]);

  const sortedRows = useMemo(() => {
    if (prazoSort === "none") return rows;
    const dir = prazoSort === "atrasoFirst" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const pa = statusPriority(a, globalStatusByRowId[a.id]);
      const pb = statusPriority(b, globalStatusByRowId[b.id]);
      if (pa !== pb) return (pa - pb) * dir;
      // Desempate: lead time maior aparece primeiro dentro do mesmo grupo (mais antigo no topo).
      return b.leadTimeTotalDays - a.leadTimeTotalDays;
    });
  }, [rows, prazoSort, globalStatusByRowId]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * pageSize;
  const pageRows = useMemo(
    () => sortedRows.slice(pageStartIndex, pageStartIndex + pageSize),
    [pageSize, pageStartIndex, sortedRows],
  );
  const visibleStart = sortedRows.length === 0 ? 0 : pageStartIndex + 1;
  const visibleEnd = Math.min(pageStartIndex + pageRows.length, sortedRows.length);

  const hasNr1Tag = (row: DashboardRow) => {
    return (row.etiqueta ?? "")
      .split(/[;,|]/)
      .map((tag) => tag.trim())
      .some((tag) => normalizeText(tag).startsWith("nr1"));
  };

  const isCurrentGlobalStep = (step: DashboardGlobalStatusItem, currentPhaseLabel: string | null) => {
    const current = normalizeText(currentPhaseLabel);
    const label = normalizeText(step.label);
    if (!current || current === "concluido") return false;
    return current.startsWith(label) || current.includes(` ${label} `) || current.includes(`${label} -`);
  };

  const isConcludedCurrentPhase = (currentPhaseLabel: string | null) => {
    return normalizeText(currentPhaseLabel) === "concluido";
  };

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Status Global</th>
                <th className="px-4 py-3">Quórum</th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPrazoSort((current) => nextPrazoSort(current))}
                      className="inline-flex items-center gap-1 text-xs uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:text-foreground"
                      aria-label="Alternar ordenação por status"
                      title="Clique para alternar: atrasos no topo, em dia no topo, ou ordem original"
                    >
                      <span>Status</span>
                      {prazoSort === "atrasoFirst" ? (
                        <ArrowUp className="h-3 w-3" />
                      ) : prazoSort === "noPrazoFirst" ? (
                        <ArrowDown className="h-3 w-3" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                    <span className="group relative inline-flex items-center">
                      <button
                        type="button"
                        aria-label="Detalhes dos SLAs do projeto"
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border/80 bg-background/70 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        i
                      </button>
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute right-0 top-full z-50 mt-2 w-80 rounded-md border border-border bg-popover p-3 text-left text-xs text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        <span className="block font-semibold normal-case tracking-normal text-foreground">
                          Status da jornada
                        </span>
                        <span className="mt-1 block normal-case tracking-normal text-muted-foreground">
                          Avaliamos os <span className="font-medium text-foreground">filhos</span> da jornada (AEP/AET/RDT). O card pai parado em
                          uma fase enquanto o filho corre <span className="font-medium text-foreground">não</span> entra como atraso. Marcamos
                          como <span className="font-medium text-foreground">Atrasado</span> se algum filho tem prazo do
                          relatório vencido ou se o tempo na fase atual excede o SLA abaixo.
                        </span>
                        <ul className="mt-2 space-y-1 normal-case tracking-normal">
                          {SLA_REFERENCIA.map((item) => (
                            <li key={item.etapa} className="flex justify-between gap-2">
                              <span className="text-foreground">{item.etapa}</span>
                              <span className="whitespace-nowrap text-muted-foreground">{item.dias}</span>
                            </li>
                          ))}
                        </ul>
                        <span className="mt-2 block normal-case tracking-normal text-muted-foreground">
                          Fonte: <span className="font-mono text-[11px]">src/core/constants/pipefy.constants.ts</span>{" "}
                          (NR1_SLA_DAYS).
                        </span>
                      </span>
                    </span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-center text-sm text-muted-foreground" colSpan={4}>
                    Nenhum card encontrado.
                  </td>
                </tr>
              ) : null}
              {pageRows.map((row) => {
                const globalStatus = globalStatusByRowId[row.id];
                const statusSteps = globalStatus?.steps ?? row.operational.stepper;
                const currentPhaseLabel = globalStatus?.currentPhaseLabel ?? row.faseAtual;
                const currentPhaseDays = globalStatus ? globalStatus.currentPhaseDays : row.agingDias;
                const concludedCurrentPhase = isConcludedCurrentPhase(currentPhaseLabel);

                return (
                  <tr
                    key={row.id}
                    className={cn(
                      "cursor-pointer border-b border-border/70 hover:bg-muted/30",
                      concludedCurrentPhase && "bg-sky-50/80 hover:bg-sky-100/70",
                    )}
                    onClick={() => onOpenRow(row)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenRow(row);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold">{row.empresa}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {row.tier ? (
                          <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs text-primary">
                            {row.tier}
                          </span>
                        ) : null}
                        {row.squad ? (
                          <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs">{row.squad}</span>
                        ) : null}
                        {hasNr1Tag(row) ? (
                          <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs text-foreground">
                            NR1
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap gap-1">
                        {statusSteps.map((step, idx) => {
                          const currentStep = isCurrentGlobalStep(step, currentPhaseLabel);
                          return (
                            <span
                              key={step.key}
                              className={cn(
                                "inline-flex items-center rounded-md px-2 py-0.5 text-xs transition-colors",
                                semaforoClass(step.semaforo),
                                currentStep &&
                                  "border border-primary font-semibold shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.18)]",
                              )}
                            >
                              {idx + 1}. {step.label}
                            </span>
                          );
                        })}
                      </div>
                      {!concludedCurrentPhase ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Fase atual: {currentPhaseLabel || "-"} ({formatDays(currentPhaseDays)})
                        </p>
                      ) : null}
                      {row.esperaAteVisitaDias !== null && normalizeText(currentPhaseLabel).includes("agend") ? (
                        <p className="text-xs text-muted-foreground">
                          Espera até visita: {row.esperaAteVisitaDias} dias
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <span
                        className={cn(
                          "inline-flex rounded-md px-2 py-1 text-xs",
                          row.quorumAtingido === true
                            ? "bg-primary/10 text-primary"
                            : row.quorumAtingido === false
                              ? "bg-secondary/20 text-foreground"
                              : "bg-muted text-muted-foreground",
                        )}
                      >
                        {row.quorumAtingido === null ? "-" : row.quorumAtingido ? "Atingido" : "Pendente"}
                      </span>
                      <p className="mt-2 text-xs text-muted-foreground">
                        COPSOQ: {row.statusCopsoq || "Sem vínculo"}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      {(() => {
                        const status: JornadaStatusValue | "Concluído" = concludedCurrentPhase
                          ? "Concluído"
                          : (globalStatus?.statusJornada ??
                              (row.aepAtrasado || row.operational.situacao === "TRAVADO" ? "Atrasado" : "Em dia"));
                        return (
                          <>
                            <span
                              className={cn(
                                "inline-flex rounded-md px-2 py-1 text-xs",
                                status === "Atrasado"
                                  ? "bg-destructive/10 text-destructive"
                                  : status === "Concluído"
                                    ? "border border-sky-200 bg-sky-50 text-sky-700"
                                    : "bg-primary/10 text-primary",
                              )}
                              title={status}
                            >
                              {status}
                            </span>
                          </>
                        );
                      })()}
                      <p className="mt-2 text-xs text-muted-foreground">Lead Time: {row.leadTimeTotalDays} dias</p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>
            Mostrando {visibleStart}-{visibleEnd} de {sortedRows.length}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              Linhas
              <select
                className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
                value={pageSize}
                onChange={(event) => setPageSize(Number(event.target.value))}
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <span>
              Página {safeCurrentPage} de {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={safeCurrentPage <= 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              >
                Próxima
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
