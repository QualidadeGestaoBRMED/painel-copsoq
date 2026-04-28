import { useMemo } from "react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { cn } from "@/src/lib/utils";
import type { AuditData, DashboardRow, FlowStageStatus, Nr1FlowTree } from "@/src/types/dashboard";

type Props = {
  selected: DashboardRow | null;
  onClose: () => void;
  selectedAudit: AuditData | null;
  auditLoadingCardId: string | null;
  auditError: string | null;
  formatDays: (value: number | null) => string;
  flowTree: Nr1FlowTree | null;
};

function phaseChipClass(state: FlowStageStatus) {
  if (state === "done") return "border-primary/40 bg-primary/10 text-primary";
  if (state === "current") return "border-secondary/50 bg-secondary/20 text-foreground";
  return "border-border bg-muted text-muted-foreground";
}

function statusLabel(status: FlowStageStatus) {
  if (status === "done") return "concluído";
  if (status === "current") return "atual";
  return "pendente";
}

function stageDotClass(status: FlowStageStatus) {
  if (status === "done") return "border-primary bg-primary";
  if (status === "current") return "border-secondary bg-secondary";
  return "border-border bg-card";
}

function stageTextClass(status: FlowStageStatus) {
  if (status === "done") return "text-primary";
  if (status === "current") return "text-foreground";
  return "text-muted-foreground";
}

export function DashboardDetailsModal({
  selected,
  onClose,
  selectedAudit,
  auditLoadingCardId,
  auditError,
  formatDays,
  flowTree,
}: Props) {
  const slaExceeded =
    selected?.nr1Milestones.slaAtualDias !== null &&
    selected?.nr1Milestones.slaAtualLimiteDias !== null &&
    (selected?.nr1Milestones.slaAtualDias ?? 0) > (selected?.nr1Milestones.slaAtualLimiteDias ?? 0);
  const slaBoxClass = slaExceeded
    ? "border-destructive/40 bg-destructive/10 text-destructive"
    : "border-primary/30 bg-primary/10 text-primary";
  const slaLabel = slaExceeded ? "SLA estourado" : "Dentro do SLA atual";

  const attentionItems = useMemo(() => {
    if (!selected) return [];
    const list: string[] = [];
    if (slaExceeded) {
      list.push(
        `Fase atual acima do limite: ${selected.nr1Milestones.slaAtualDias ?? "-"} dias úteis para SLA de ${selected.nr1Milestones.slaAtualLimiteDias ?? "-"} dias úteis.`,
      );
    }
    if (selected.nr1Milestones.copsoqPendente) {
      list.push("Dependência COPSOQ ativa: acompanhar quórum/checklist para liberar avanço.");
    }
    if (selected.nr1Milestones.visitaObrigatoria && !selected.nr1Milestones.visitaRealizada) {
      list.push("Visita externa obrigatória ainda não realizada.");
    }
    if (selected.nr1Milestones.visitaRealizada && !selected.nr1Milestones.laudoEmitido) {
      list.push("Visita já ocorreu, mas laudo ainda não foi emitido.");
    }
    if (list.length === 0) list.push("Fluxo sem bloqueio imediato. Manter monitoramento de rotina.");
    return list;
  }, [selected, slaExceeded]);

  const historyHighlights = useMemo(() => {
    if (!selectedAudit) return [];
    return [...selectedAudit.items]
      .filter((item) => item.days > 0)
      .sort((a, b) => b.days - a.days)
      .slice(0, 4);
  }, [selectedAudit]);

  if (!selected) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="h-auto max-h-[88vh] w-full max-w-[1200px] overflow-y-auto rounded-lg border border-border bg-card p-4 text-card-foreground shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">{selected.empresa}</h2>
            <p className="text-sm text-muted-foreground">Rastreabilidade objetiva do Roadmap NR-01 + COPSOQ</p>
          </div>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Dados do Cliente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p><strong>Tier:</strong> {selected.tier || "-"}</p>
              <p><strong>Squad:</strong> {selected.squad || "-"}</p>
              <p><strong>Gestor da Conta:</strong> {selected.gestorConta}</p>
              <p><strong>Responsável:</strong> {selected.responsavelElaboracao || "-"}</p>
              <p><strong>Ativos ADM/OP:</strong> {selected.ativosAdm || "-"} / {selected.ativosOp || "-"}</p>
              <p><strong>Lead Time:</strong> {selected.leadTimeTotalDays} dias</p>
              <p>
                <strong>Quadro NR1:</strong>{" "}
                {selected.quadroAtivosNr1 ? (
                  <a className="text-primary underline" href={selected.quadroAtivosNr1} target="_blank" rel="noreferrer">
                    Abrir
                  </a>
                ) : "-"}
              </p>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Árvore do Processo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className={cn("rounded-md border px-3 py-2 text-sm", slaBoxClass)}>
                <p className="font-semibold">{slaLabel}</p>
                {selected.nr1Milestones.slaAtualLimiteDias !== null ? (
                  <p className="text-xs">
                    SLA atual: {selected.nr1Milestones.slaAtualDias ?? "-"} / {selected.nr1Milestones.slaAtualLimiteDias} dias úteis
                  </p>
                ) : (
                  <p className="text-xs">SLA atual sem marco suficiente para cálculo.</p>
                )}
              </div>

              <div className="rounded-md border border-border bg-muted/20 px-3 py-2 text-sm">
                <p>
                  <strong>Roadmap NR-01:</strong> {selected.faseAtual || "-"} ({formatDays(selected.agingDias)})
                </p>
                <p className="mt-1">
                  <strong>COPSOQ:</strong> {selected.statusCopsoq || "Sem vínculo encontrado"}
                </p>
              </div>

              <div className="rounded-md border border-border bg-background p-3">
                <div className="flex items-start gap-3">
                  <span className="mt-1 h-3 w-3 rounded-full border border-primary bg-primary" />
                  <div>
                    <p className="font-semibold">{flowTree?.title ?? selected.empresa}</p>
                    <p className="text-xs text-muted-foreground">
                      Grupo: {flowTree?.group ?? selected.grupoEmpresa ?? "-"} · Lead time consolidado:{" "}
                      {flowTree?.leadTimeDays ?? selected.leadTimeTotalDays} dias
                    </p>
                  </div>
                </div>

                <div className="ml-1.5 mt-3 space-y-3 border-l border-border pl-5">
                  {(flowTree?.demands ?? []).map((demand) => (
                    <div key={demand.type} className="relative">
                      <span className="absolute -left-[27px] top-3 h-px w-5 bg-border" />
                      <span className={cn("absolute -left-[31px] top-2 h-2.5 w-2.5 rounded-full border", stageDotClass(demand.status))} />
                      <div className="rounded-md border border-border bg-muted/20 p-3">
                        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">{demand.label}</p>
                            <p className="text-xs text-muted-foreground">
                              Roadmap: {demand.currentRoadmapPhase ?? "-"} · COPSOQ: {demand.currentCopsoqPhase ?? "-"}
                            </p>
                          </div>
                          <span className={cn("rounded-md border px-2 py-1 text-xs", phaseChipClass(demand.status))}>
                            {statusLabel(demand.status)}
                          </span>
                        </div>

                        <div className="grid gap-3 lg:grid-cols-[1fr_0.9fr]">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Roadmap</p>
                            <div className="space-y-1.5">
                              {demand.roadmapStages.map((stage, idx) => (
                                <div key={stage.id} className="grid grid-cols-[14px_1fr_auto] items-center gap-2 text-xs">
                                  <span className={cn("h-2.5 w-2.5 rounded-full border", stageDotClass(stage.status))} />
                                  <span className={cn("truncate", stageTextClass(stage.status))}>{stage.label}</span>
                                  <span className="text-muted-foreground">{idx + 1}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2 border-l border-border pl-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Pesquisa COPSOQ
                            </p>
                            {demand.copsoqCount > 0 ? (
                              <div className="space-y-1.5">
                                {demand.copsoqStages.map((stage) => (
                                  <div key={stage.id} className="grid grid-cols-[14px_1fr] items-center gap-2 text-xs">
                                    <span className={cn("h-2.5 w-2.5 rounded-full border", stageDotClass(stage.status))} />
                                    <span className={cn("truncate", stageTextClass(stage.status))}>{stage.label}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">Sem card COPSOQ vinculado a este ramo.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Ação Recomendável Agora</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {attentionItems.map((item) => (
                <p key={item} className="rounded-md border border-border bg-muted/20 px-3 py-2">
                  {item}
                </p>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Histórico Resumido</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {auditLoadingCardId === selected.id ? <p className="text-muted-foreground">Carregando histórico...</p> : null}
              {auditError ? <p className="text-destructive">{auditError}</p> : null}
              {selectedAudit ? (
                <>
                  <p className="text-muted-foreground">
                    Total (Start {"->"} Hoje): {selectedAudit.totalDaysFromStart} dias
                  </p>
                  {historyHighlights.length > 0 ? (
                    historyHighlights.map((item) => (
                      <div key={`${item.phaseName}-${item.firstTimeIn ?? "na"}`} className="rounded-md border border-border bg-muted/20 px-3 py-2">
                        <p className="font-medium">{item.phaseName}{item.isCurrent ? " (Atual)" : ""}</p>
                        <p className="text-xs text-muted-foreground">{item.days} dias</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-muted-foreground">Sem histórico suficiente para detalhamento.</p>
                  )}
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
