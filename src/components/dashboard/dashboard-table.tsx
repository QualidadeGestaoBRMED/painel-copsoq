"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { cn } from "@/src/lib/utils";
import type { DashboardRow } from "@/src/types/dashboard";

type DashboardGlobalStatusItem = {
  key: string;
  label: string;
  semaforo: DashboardRow["operational"]["stepper"][number]["semaforo"];
};

export type DashboardGlobalStatusView = {
  steps: DashboardGlobalStatusItem[];
  currentPhaseLabel: string | null;
  currentPhaseDays: number | null;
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

  useEffect(() => {
    setCurrentPage(1);
  }, [rows.length, pageSize]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * pageSize;
  const pageRows = useMemo(
    () => rows.slice(pageStartIndex, pageStartIndex + pageSize),
    [pageSize, pageStartIndex, rows],
  );
  const visibleStart = rows.length === 0 ? 0 : pageStartIndex + 1;
  const visibleEnd = Math.min(pageStartIndex + pageRows.length, rows.length);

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
                <th className="px-4 py-3">Prazo</th>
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

                return (
                  <tr
                    key={row.id}
                    className="cursor-pointer border-b border-border/70 hover:bg-muted/30"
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
                      <p className="mt-2 text-xs text-muted-foreground">
                        Fase atual: {currentPhaseLabel || "-"} ({formatDays(currentPhaseDays)})
                      </p>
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
                      <span
                        className={cn(
                          "inline-flex rounded-md px-2 py-1 text-xs",
                          row.operational.situacao === "TRAVADO" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
                        )}
                      >
                        {row.operational.statusSaude}
                      </span>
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
            Mostrando {visibleStart}-{visibleEnd} de {rows.length}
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
