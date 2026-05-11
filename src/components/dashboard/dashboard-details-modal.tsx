import { useMemo } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/src/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Progress } from "@/src/components/ui/progress";
import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import { cn } from "@/src/lib/utils";
import type {
  AuditData,
  DashboardRow,
  FlowStageStatus,
  Nr1FlowDemand,
  Nr1FlowStage,
  Nr1FlowTree,
} from "@/src/types/dashboard";

type Props = {
  selected: DashboardRow | null;
  onClose: () => void;
  selectedAudit: AuditData | null;
  auditLoadingCardId: string | null;
  auditError: string | null;
  formatDays: (value: number | null) => string;
  flowTree: Nr1FlowTree | null;
  jornadaStatus?: JornadaStatusSummary | null;
};

type JornadaStatusSummary = {
  statusJornada: "Atrasado" | "Em dia";
  statusJornadaMotivo: string;
};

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

function badgeVariant(status: FlowStageStatus, blocked = false): "default" | "secondary" | "muted" | "destructive" {
  if (blocked) return "destructive";
  if (status === "done") return "default";
  if (status === "current") return "secondary";
  return "muted";
}

function normalizeMatchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function splitJornadaReasons(motivo: string | null | undefined) {
  return String(motivo ?? "")
    .split(" · ")
    .map((reason) => reason.trim())
    .filter(Boolean);
}

function delayReasonsForDemand(demand: Nr1FlowDemand, motivo: string | null | undefined) {
  const demandKeys = new Set([demand.type, demand.label].map(normalizeMatchText));
  return splitJornadaReasons(motivo).filter((reason) => {
    const prefix = reason.split(":")[0]?.trim();
    if (!prefix) return false;
    return demandKeys.has(normalizeMatchText(prefix));
  });
}

function formatDelayReason(reason: string) {
  const separatorIndex = reason.indexOf(":");
  return separatorIndex >= 0 ? reason.slice(separatorIndex + 1).trim() : reason;
}

// COPSOQ "bloqueando" deve refletir DEMORA além do SLA da fase atual — não
// presença de COPSOQ ativo em si. Pesquisa em "Em Pesquisa" há 5 dias é o passo
// natural; só vira bloqueio quando ultrapassa 10 dias úteis (SLA copsoqResposta)
// ou 15 dias úteis na elaboração (SLA elaboracao).
function isCopsoqBlocking(demand: Nr1FlowDemand) {
  if (demand.copsoqCount === 0) return false;
  const phase = (demand.currentCopsoqPhase ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (!phase) return false;
  if (phase.includes("final") || phase.includes("arquivo")) return false;
  const currentStage = demand.copsoqStages.find((stage) => stage.status === "current");
  const days = currentStage?.days ?? null;
  if (days === null) return false;
  if ((phase.includes("em pesquisa") || phase.includes("checklist")) && days > NR1_SLA_DAYS.copsoqResposta) {
    return true;
  }
  if ((phase.includes("avaliacao") || phase.includes("laudo")) && days > NR1_SLA_DAYS.elaboracao) {
    return true;
  }
  return false;
}

function demandSummary(demand: Nr1FlowDemand) {
  const roadmap = demand.currentRoadmapPhase ?? "sem fase Roadmap atual";
  if (!demand.roadmapStages.some((stage) => stage.id === "pesquisa")) return `Roadmap: ${roadmap}`;
  const copsoq = demand.copsoqCount > 0 ? (demand.currentCopsoqPhase ?? "sem fase atual") : "sem card COPSOQ";
  return `Roadmap: ${roadmap} - COPSOQ: ${copsoq}`;
}

function pipefyCardUrl(cardId: string) {
  return `https://app.pipefy.com/open-cards/${cardId}`;
}

function IdLink({ label, id }: { label: string; id: string }) {
  return (
    <a
      className="inline-flex items-center rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
      href={pipefyCardUrl(id)}
      target="_blank"
      rel="noreferrer"
      title={`Abrir card ${id} no Pipefy`}
    >
      {label}: {id}
    </a>
  );
}

function CopsoqInline({ stages }: { stages: Nr1FlowStage[] }) {
  if (!stages.length) return <p className="mt-2 text-[11px] text-muted-foreground">Sem COPSOQ vinculado.</p>;

  return (
    <div className="rounded-md border border-border bg-background/70 p-3">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">COPSOQ</p>
      <Accordion className="space-y-1.5">
        {stages.map((stage, index) => (
          <AccordionItem key={stage.id} value={stage.id}>
            <div className="relative pl-6">
              {index < stages.length - 1 ? <span className="absolute left-[7px] top-6 h-[calc(100%-0.5rem)] w-px bg-border" /> : null}
              <span className={cn("absolute left-0 top-2.5 h-3.5 w-3.5 rounded-full border-2 border-card", stageDotClass(stage.status))} />
              <div className={cn("rounded-md border", stageRowClass(stage.status))}>
                <AccordionTrigger className="px-2.5 py-1.5">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">{stage.label}</span>
                    <Badge variant={badgeVariant(stage.status)}>{statusLabel(stage.status)}</Badge>
                    {stage.days !== null ? <span className="text-[11px] text-muted-foreground">{stage.days} dias</span> : null}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-2.5 pb-2 pt-0">
                  <div className="rounded-md border border-border bg-card px-2 py-1.5 text-[11px] text-muted-foreground">
                    <p>
                      <strong className="text-foreground">Status:</strong> {statusLabel(stage.status)}
                    </p>
                    <p>
                      <strong className="text-foreground">Tempo:</strong> {stage.days !== null ? `${stage.days} dias` : "-"}
                    </p>
                  </div>
                </AccordionContent>
              </div>
            </div>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

function stageRowClass(status: FlowStageStatus, blocked = false) {
  if (blocked) return "border-destructive/40 bg-destructive/10";
  if (status === "done") return "border-primary/30 bg-primary/10";
  if (status === "current") return "border-secondary/50 bg-secondary/20";
  return "border-border bg-background";
}

function StageTimeline({ demand, blocked }: { demand: Nr1FlowDemand; blocked: boolean }) {
  const copsoqCardId = demand.copsoqCardIds[0] ?? null;

  return (
    <Accordion className="space-y-2">
      {demand.roadmapStages.map((stage, index) => {
        const stageBlocked = blocked && stage.id === "pesquisa";
        return (
          <AccordionItem key={stage.id} value={stage.id}>
            <div className="relative pl-8">
              {index < demand.roadmapStages.length - 1 ? (
                <span className="absolute left-[11px] top-8 h-[calc(100%-1rem)] w-px bg-border" />
              ) : null}
              <span className={cn("absolute left-0 top-3 h-5 w-5 rounded-full border-4 border-card", stageDotClass(stage.status))} />
              <div className={cn("rounded-md border", stageRowClass(stage.status, stageBlocked))}>
                <AccordionTrigger className="px-3 py-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{stage.label}</span>
                    {stage.id === "pesquisa" && copsoqCardId ? <IdLink label="Pesquisa" id={copsoqCardId} /> : null}
                    <Badge variant={badgeVariant(stage.status, stageBlocked)}>
                      {stageBlocked ? "bloqueado" : statusLabel(stage.status)}
                    </Badge>
                    {stage.days !== null ? <span className="text-xs text-muted-foreground">{stage.days} dias</span> : null}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-3 pb-3 pt-0">
                  <div className="rounded-md border border-border bg-card p-3 text-xs">
                    <div className="grid gap-2 text-muted-foreground sm:grid-cols-3">
                      <p>
                        <strong className="text-foreground">Etapa:</strong> {stage.label}
                      </p>
                      <p>
                        <strong className="text-foreground">Status:</strong> {stageBlocked ? "bloqueado" : statusLabel(stage.status)}
                      </p>
                      <p>
                        <strong className="text-foreground">Tempo:</strong> {stage.days !== null ? `${stage.days} dias` : "-"}
                      </p>
                    </div>
                    {stageBlocked ? (
                      <p className="mt-2 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-destructive">
                        A pesquisa COPSOQ ainda segura o avanço deste ramo.
                      </p>
                    ) : null}
                    {stage.id === "pesquisa" ? <div className="mt-3"><CopsoqInline stages={demand.copsoqStages} /></div> : null}
                  </div>
                </AccordionContent>
              </div>
            </div>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}

function UnifiedFlow({ demand, blocked }: { demand: Nr1FlowDemand; blocked: boolean }) {
  return (
    <div className="space-y-3">
      <StageTimeline demand={demand} blocked={blocked} />
      <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
        <p>
          <strong className="text-foreground">Roadmap:</strong> {demand.currentRoadmapPhase ?? "-"}
        </p>
        <p>
          <strong className="text-foreground">COPSOQ:</strong> {demand.currentCopsoqPhase ?? "-"}
        </p>
        <p>
          <strong className="text-foreground">Origem:</strong> {demand.planned ? "tipo de serviço do card" : "evidência encontrada"}
        </p>
      </div>
    </div>
  );
}

function quorumProgress(row: DashboardRow) {
  if (row.quorumAtingido === true) return { value: 100, label: "Quórum atingido" };
  if (row.quorumAtingido === false) return { value: 0, label: "Quórum pendente" };
  return { value: 0, label: "Quórum sem base no vínculo atual" };
}

export function DashboardDetailsModal({
  selected,
  onClose,
  selectedAudit,
  auditLoadingCardId,
  auditError,
  formatDays,
  flowTree,
  jornadaStatus,
}: Props) {
  const slaExceeded =
    selected?.nr1Milestones.slaAtualDias !== null &&
    selected?.nr1Milestones.slaAtualLimiteDias !== null &&
    (selected?.nr1Milestones.slaAtualDias ?? 0) > (selected?.nr1Milestones.slaAtualLimiteDias ?? 0);
  const slaLabel = slaExceeded ? "SLA estourado" : "Dentro do SLA atual";
  const quorum = selected ? quorumProgress(selected) : { value: 0, label: "-" };
  const flowCopsoqPhase = flowTree?.demands.find((demand) => demand.currentCopsoqPhase)?.currentCopsoqPhase ?? null;
  const displayedCopsoqPhase = selected?.statusCopsoq || flowCopsoqPhase || null;
  const rootCardId = selected?.rootCardId || flowTree?.demands.flatMap((demand) => demand.rootCardIds)[0] || null;

  const attentionItems = useMemo(() => {
    if (!selected) return [];
    const list: string[] = [];
    if (slaExceeded) {
      list.push(
        `Fase atual acima do limite: ${selected.nr1Milestones.slaAtualDias ?? "-"} dias úteis para SLA de ${selected.nr1Milestones.slaAtualLimiteDias ?? "-"} dias úteis.`,
      );
    }
    if (selected.nr1Milestones.copsoqPendente) {
      list.push("Dependência COPSOQ ativa: acompanhar a etapa atual da pesquisa para liberar avanço.");
    }
    if (selected.nr1Milestones.visitaObrigatoria && !selected.nr1Milestones.visitaRealizada) {
      list.push("Visita externa obrigatória ainda não realizada.");
    }
    if (selected.nr1Milestones.visitaRealizada && !selected.nr1Milestones.laudoEmitido) {
      list.push("Visita já ocorreu ou relatório foi anexado, mas o laudo final ainda não foi emitido.");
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

  const alertVariant = slaExceeded ? "destructive" : selected.nr1Milestones.copsoqPendente ? "warning" : "default";

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="h-auto max-h-[88vh] w-full max-w-[1180px] overflow-y-auto rounded-lg border border-border bg-card p-4 text-card-foreground shadow-lg"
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

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Card className="shadow-none">
            <CardContent className="p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Serviço</p>
              <p className="mt-1 text-lg font-semibold">{flowTree?.servicePackageLabel ?? selected.servicePackageLabel}</p>
              <p className="text-xs text-muted-foreground">Definido pelo card ({flowTree?.servicePackageSource ?? selected.servicePackageSource}).</p>
            </CardContent>
          </Card>
          <Card className="shadow-none">
            <CardContent className="grid grid-cols-2 gap-2 p-3 text-sm">
              <p><strong>Tier:</strong> {selected.tier || "-"}</p>
              <p><strong>Squad:</strong> {selected.squad || "-"}</p>
              <p className="col-span-2"><strong>Gestor:</strong> {selected.gestorConta}</p>
              <p className="col-span-2"><strong>Responsável:</strong> {selected.responsavelElaboracao || "-"}</p>
            </CardContent>
          </Card>
          <Card className="shadow-none">
            <CardContent className="space-y-1 p-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Estado atual</p>
              <p><strong>Roadmap:</strong> {selected.faseAtual || "-"}</p>
              <p><strong>COPSOQ:</strong> {displayedCopsoqPhase || "Sem vínculo"}</p>
              <p className="text-xs text-muted-foreground">Lead time: {flowTree?.leadTimeDays ?? selected.leadTimeTotalDays} dias</p>
            </CardContent>
          </Card>
          <Alert variant={alertVariant} className="flex flex-col justify-center">
            <AlertTitle>{slaLabel}</AlertTitle>
            <AlertDescription>
              <p>
                SLA: {selected.nr1Milestones.slaAtualDias ?? "-"} / {selected.nr1Milestones.slaAtualLimiteDias ?? "-"} dias úteis
              </p>
              <p>{quorum.label}</p>
              {displayedCopsoqPhase ? <Progress className="mt-2" value={quorum.value} /> : null}
            </AlertDescription>
          </Alert>
        </div>

        <Card className="mt-3">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Roadmap unificado</CardTitle>
                <CardDescription>
                  Uma jornada por empresa. O COPSOQ aparece dentro do passo Pesquisa, sem virar um segundo processo concorrente.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-md border border-border bg-muted/20 p-3">
              <div className="mb-3 flex items-start gap-3">
                <span className="mt-1 h-3 w-3 rounded-full border border-primary bg-primary" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{flowTree?.title ?? selected.empresa}</p>
                    {rootCardId ? <IdLink label="Card" id={rootCardId} /> : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Grupo: {flowTree?.group ?? selected.grupoEmpresa ?? "-"}
                  </p>
                </div>
              </div>

              <Accordion key={selected.id} className="space-y-3">
                {(flowTree?.demands ?? []).map((demand, index) => {
                  const blocked = isCopsoqBlocking(demand);
                  const delayReasons = delayReasonsForDemand(demand, jornadaStatus?.statusJornadaMotivo);
                  const delayed = delayReasons.length > 0;
                  return (
                    <AccordionItem key={demand.type} value={demand.type} disabled={demand.status === "pending" && !demand.planned}>
                      <Card className={cn("overflow-hidden rounded-md shadow-none", (blocked || delayed) && "border-l-4 border-l-destructive")}>
                        <CardHeader className="bg-background p-3">
                          <AccordionTrigger>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                                  {index + 1}
                                </span>
                                <CardTitle className="text-base">{demand.label}</CardTitle>
                                {demand.executionCardIds[0] ? <IdLink label="Card" id={demand.executionCardIds[0]} /> : null}
                                <Badge variant={badgeVariant(demand.status, blocked)}>
                                  {blocked ? "COPSOQ bloqueando" : statusLabel(demand.status)}
                                </Badge>
                                {delayed ? <Badge variant="destructive">atrasado</Badge> : null}
                                {demand.planned ? <Badge variant="outline">previsto no serviço</Badge> : <Badge variant="muted">evidência</Badge>}
                              </div>
                              <CardDescription className="text-xs">{demandSummary(demand)}</CardDescription>
                            </div>
                          </AccordionTrigger>
                        </CardHeader>
                        <AccordionContent className="px-3 pb-3 pt-0">
                          {delayed ? (
                            <Alert variant="destructive" className="mb-3">
                              <AlertTitle>{demand.status === "done" ? "Concluído com atraso" : "Atrasado"}</AlertTitle>
                              <AlertDescription className="space-y-1">
                                {delayReasons.map((reason) => (
                                  <p key={reason}>{formatDelayReason(reason)}</p>
                                ))}
                                {blocked ? <Progress className="mt-2" value={quorum.value} /> : null}
                              </AlertDescription>
                            </Alert>
                          ) : blocked ? (
                            <Alert variant="destructive" className="mb-3">
                              <AlertTitle>Atenção neste ramo</AlertTitle>
                              <AlertDescription>
                                A pesquisa COPSOQ ainda segura o avanço do Roadmap. {quorum.label}.
                                <Progress className="mt-2" value={quorum.value} />
                              </AlertDescription>
                            </Alert>
                          ) : null}
                          <UnifiedFlow demand={demand} blocked={blocked} />
                        </AccordionContent>
                      </Card>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            </div>
          </CardContent>
        </Card>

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
                        <p className={cn("text-xs", item.isCurrent ? "text-foreground" : "text-muted-foreground")}>{item.days} dias</p>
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
