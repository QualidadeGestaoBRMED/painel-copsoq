"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { memo, useEffect, useMemo, useState } from "react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { HoverTooltip } from "@/src/components/ui/hover-tooltip";
import { StatusBadge, type StatusBadgeTone } from "@/src/components/ui/status-badge";
import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import type { GlobalStatusResolver } from "@/src/core/services/dashboard-global-status.service";
import { cn } from "@/src/lib/utils";
import type {
  DashboardGlobalStatusItem,
  DashboardGlobalStatusView,
  DashboardRow,
} from "@/src/types/dashboard";

type JornadaStatusValue = "Atrasado" | "Em dia";

// SLAs do projeto NR-01, em dias úteis. Leva em consideração primeiro doc fornecido > src/core/constants/pipefy.constants.ts.
const SLA_REFERENCIA: Array<{ etapa: string; dias: string }> = [
  { etapa: "Agendamento de visita externa", dias: `${NR1_SLA_DAYS.visita} dias úteis` },
  { etapa: "Agendamento AET fora do RJ", dias: `${NR1_SLA_DAYS.agendamentoAetForaRj} dias úteis` },
  { etapa: "Questionário — coleta/quórum", dias: `${NR1_SLA_DAYS.copsoqResposta} dias úteis` },
  { etapa: "Elaboração do laudo (AEP/AET)", dias: `${NR1_SLA_DAYS.elaboracao} dias úteis` },
  { etapa: "Apresentação ao cliente", dias: `${NR1_SLA_DAYS.apresentacao} dias úteis` },
  { etapa: "Aprovação cliente", dias: `${NR1_SLA_DAYS.aprovacaoCliente} dias úteis` },
  { etapa: "PGR — elaboração", dias: `${NR1_SLA_DAYS.pgrElaboracao} dias úteis` },
  { etapa: "PGR — apresentação", dias: `${NR1_SLA_DAYS.pgrApresentacao} dia útil` },
];

type PrazoSort = "none" | "atrasoFirst" | "noPrazoFirst";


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

export type { DashboardGlobalStatusView };

type Props = {
  rows: DashboardRow[];
  onOpenRow: (row: DashboardRow) => void;
  semaforoClass: (color: DashboardRow["operational"]["stepper"][number]["semaforo"]) => string;
  formatDays: (value: number | null) => string;
  normalizeText: (value: string | null | undefined) => string;
  // Resolver, e não um mapa pronto: montar o status das 601 jornadas custava ~70 ms
  // de JS a cada mudança de filtro, para exibir 25 linhas. Aqui pedimos só o que
  // a página atual (ou a ordenação por prazo) realmente precisa.
  getGlobalStatus?: GlobalStatusResolver;
};

function DashboardTableComponent({
  rows,
  onOpenRow,
  semaforoClass,
  formatDays,
  normalizeText,
  getGlobalStatus,
}: Props) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [prazoSort, setPrazoSort] = useState<PrazoSort>("none");

  useEffect(() => {
    setCurrentPage(1);
  }, [rows.length, pageSize, prazoSort]);

  // Ordenar por prazo é o único caso que exige o status de TODAS as linhas; na
  // ordem padrão resolvemos apenas as 25 da página.
  const sortedRows = useMemo(() => {
    if (prazoSort === "none") return rows;
    const dir = prazoSort === "atrasoFirst" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const pa = statusPriority(a, getGlobalStatus?.(a));
      const pb = statusPriority(b, getGlobalStatus?.(b));
      if (pa !== pb) return (pa - pb) * dir;
      // Desempate: lead time maior aparece primeiro dentro do mesmo grupo (mais antigo no topo).
      return b.leadTimeTotalDays - a.leadTimeTotalDays;
    });
  }, [rows, prazoSort, getGlobalStatus]);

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
                    <HoverTooltip
                      side="left"
                      width={320}
                      trigger={
                        <button
                          type="button"
                          aria-label="Detalhes dos SLAs do projeto"
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border/80 bg-background/70 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                        >
                          i
                        </button>
                      }
                    >
                      <span className="block font-semibold normal-case tracking-normal text-foreground">
                        Status da jornada
                      </span>
                      <span className="mt-1 block normal-case tracking-normal text-muted-foreground">
                        Avaliamos os <span className="font-medium text-foreground">filhos</span> da jornada (AEP/AET). O card pai parado em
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
                    </HoverTooltip>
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
                const globalStatus = getGlobalStatus?.(row);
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
                      <StatusBadge
                        tone={
                          row.quorumAtingido === true
                            ? "success"
                            : row.quorumAtingido === false
                              ? "warning"
                              : "muted"
                        }
                      >
                        {row.quorumAtingido === null ? "-" : row.quorumAtingido ? "Atingido" : "Pendente"}
                      </StatusBadge>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Questionário: {row.statusCopsoq || "Sem vínculo"}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      {(() => {
                        const status: JornadaStatusValue | "Concluído" = concludedCurrentPhase
                          ? "Concluído"
                          : (globalStatus?.statusJornada ??
                              (row.aepAtrasado || row.operational.situacao === "TRAVADO" ? "Atrasado" : "Em dia"));
                        const tone: StatusBadgeTone =
                          status === "Atrasado" ? "destructive" : status === "Concluído" ? "concluido" : "success";
                        return (
                          <StatusBadge tone={tone} title={status}>
                            {status}
                          </StatusBadge>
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

// Memoizado: com os filtros deferidos, o commit urgente de cada tecla mantém as
// mesmas props aqui, e sem memo o React reconciliaria a tabela inteira de novo.
export const DashboardTable = memo(DashboardTableComponent);
