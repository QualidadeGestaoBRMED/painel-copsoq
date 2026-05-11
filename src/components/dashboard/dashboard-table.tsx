"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import { cn } from "@/src/lib/utils";
import type { DashboardRow } from "@/src/types/dashboard";

// SLAs do projeto NR-01, em dias úteis. Documentado em src/core/constants/pipefy.constants.ts
// (DEFAULT_SLA_DAYS e NR1_SLA_DAYS). Refletimos aqui apenas para a tooltip do header.
const SLA_REFERENCIA: Array<{ etapa: string; dias: string }> = [
  { etapa: "Agendamento de visita externa", dias: "5 dias úteis" },
  { etapa: "Agendamento AET fora do RJ", dias: "3 dias úteis" },
  { etapa: "COPSOQ — coleta/quórum", dias: "10 dias úteis" },
  { etapa: "Elaboração do laudo (AEP/AET)", dias: "15 dias úteis" },
  { etapa: "Apresentação ao cliente", dias: "16 dias úteis" },
  { etapa: "PGR — elaboração", dias: "5 dias úteis" },
  { etapa: "PGR — apresentação", dias: "1 dia útil" },
  { etapa: "Aprovação cliente (default)", dias: "5 dias úteis" },
];

type PrazoSort = "none" | "atrasoFirst" | "noPrazoFirst";

// Heurística pra inferir o SLA esperado da fase atual quando o backend não preencheu
// `slaAtualLimiteDias`. Cobre o caso de cards parados em "Agendamento de Visita" há 75
// dias úteis sendo classificados como "No Prazo" pela ausência do limite computado.
function inferSlaFromFase(fase: string | null): number | null {
  if (!fase) return null;
  const norm = fase
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (norm.includes("agendamento") || norm.includes("visita")) return NR1_SLA_DAYS.visita;
  if (norm.includes("elaboracao")) return NR1_SLA_DAYS.elaboracao;
  if (norm.includes("apresenta")) return NR1_SLA_DAYS.apresentacao;
  if (norm.includes("pgr")) return NR1_SLA_DAYS.pgrElaboracao;
  if (norm.includes("aprovacao")) return NR1_SLA_DAYS.pgrApresentacao;
  if (norm.includes("aguardando relat")) return NR1_SLA_DAYS.copsoqResposta;
  return null;
}

// Score menor = mais crítico (vai pro topo quando ordenando por "atraso primeiro").
function prazoPriority(row: DashboardRow): number {
  const travado = row.operational.situacao === "TRAVADO";
  const slaEstourado =
    row.nr1Milestones.slaAtualDias !== null &&
    row.nr1Milestones.slaAtualLimiteDias !== null &&
    row.nr1Milestones.slaAtualDias > row.nr1Milestones.slaAtualLimiteDias;
  // Fallback: usa fase atual + aging quando o backend não preencheu slaAtualLimiteDias.
  const slaInferido = inferSlaFromFase(row.faseAtual);
  const heuristicaAtraso =
    slaInferido !== null && row.agingDias !== null && row.agingDias > slaInferido;
  if (travado && row.aepAtrasado) return 0;
  if (row.aepAtrasado) return 1;
  if (travado) return 2;
  if (slaEstourado || heuristicaAtraso) return 3;
  return 4;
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
      const pa = prazoPriority(a);
      const pb = prazoPriority(b);
      if (pa !== pb) return (pa - pb) * dir;
      // Desempate: lead time maior aparece primeiro dentro do mesmo grupo (mais antigo no topo).
      return b.leadTimeTotalDays - a.leadTimeTotalDays;
    });
  }, [rows, prazoSort]);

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
                      aria-label="Alternar ordenação por prazo"
                      title="Clique para alternar: atrasos no topo, no prazo no topo, ou ordem original"
                    >
                      <span>Prazo</span>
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
                          SLAs do projeto NR-01
                        </span>
                        <span className="mt-1 block normal-case tracking-normal text-muted-foreground">
                          Tempos máximos esperados por etapa, em dias úteis. Quando o aging
                          da fase atual excede esses limites, o card entra como{" "}
                          <span className="font-medium text-foreground">Atraso</span>.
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
