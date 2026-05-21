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
  PesquisaSnapshotItem,
  QuorumData,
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
  pesquisaItems?: PesquisaSnapshotItem[];
};

type JornadaStatusSummary = {
  statusJornada: "Atrasado" | "Em dia";
  statusJornadaMotivo: string;
};

type BadgeVariant = "default" | "secondary" | "muted" | "destructive";

const STAGE_STYLE: Record<FlowStageStatus, { label: string; dot: string; badge: BadgeVariant; row: string }> = {
  done: { label: "concluído", dot: "border-primary bg-primary", badge: "default", row: "border-primary/30 bg-primary/10" },
  current: { label: "atual", dot: "border-secondary bg-secondary", badge: "secondary", row: "border-secondary/50 bg-secondary/20" },
  pending: { label: "pendente", dot: "border-border bg-card", badge: "muted", row: "border-border bg-background" },
};

const BLOCKED_BADGE: BadgeVariant = "destructive";
const BLOCKED_ROW = "border-destructive/40 bg-destructive/10";

const statusLabel = (status: FlowStageStatus) => STAGE_STYLE[status].label;
const stageDotClass = (status: FlowStageStatus) => STAGE_STYLE[status].dot;
const badgeVariant = (status: FlowStageStatus, blocked = false): BadgeVariant =>
  blocked ? BLOCKED_BADGE : STAGE_STYLE[status].badge;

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

import { pipefyCardUrl } from "@/src/core/utils/pipefy";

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

const stageRowClass = (status: FlowStageStatus, blocked = false) =>
  blocked ? BLOCKED_ROW : STAGE_STYLE[status].row;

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

function computeQuorum(data: QuorumData) {
  const setores = Object.values(data.respostas_por_ghe ?? {}).flatMap((ghe) => ghe.setores ?? []);
  const consideradas = setores.reduce((acc, s) => acc + Math.min(s.respostas, s.minimo_requerido), 0);
  const minimoTotal = setores.reduce((acc, s) => acc + s.minimo_requerido, 0);
  const percentual = minimoTotal > 0 ? (consideradas / minimoTotal) * 100 : 0;
  return { setores, consideradas, minimoTotal, percentual };
}

function QuorumPanel({ data }: { data: QuorumData }) {
  const { consideradas, minimoTotal, percentual } = computeQuorum(data);
  const atingido = data.quorum_atingido;

  return (
    <div className="mt-3 rounded-md border border-border bg-background/70 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Quórum da pesquisa</p>
            <span className="group relative inline-flex items-center">
              <span
                tabIndex={0}
                className="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-border text-[9px] font-semibold text-muted-foreground"
                aria-label="Sobre o cálculo do quórum"
              >
                ?
              </span>
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-0 z-50 mb-2 w-96 space-y-2 rounded-md border border-border bg-popover p-3 text-left text-[11px] leading-snug text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
              >
                <p>
                  O valor é medido pelas respostas <strong className="text-foreground">por setor</strong>, e cada um deles possui uma <strong className="text-foreground">meta mínima</strong>. <strong className="text-foreground">O quórum</strong> só é <strong className="text-foreground">atingido</strong> quando <strong className="text-foreground">todos os setores batem sua meta</strong>.
                </p>
                <p>
                  <strong className="text-foreground">Lembre-se:</strong> as respostas a mais (excedentes) de um setor não compensam a falta de resposta em outro setor.
                </p>
                <p className="font-semibold text-foreground">Por exemplo: 3 setores do mesmo GHE</p>
                <p>
                  <strong className="text-foreground">Setor A</strong> tem meta de 4 respostas e recebeu 10 ✅
                </p>
                <p>
                  <strong className="text-foreground">Setor B</strong> tem meta de 2 respostas e recebeu 6 ✅
                </p>
                <p>
                  <strong className="text-foreground">Setor C</strong> tem meta de 1 resposta e recebeu 0 <span className="font-bold text-destructive">X</span>
                </p>
                <p>
                  <strong className="text-foreground">Resultado:</strong> 6 de 7 respostas necessárias; <strong className="text-foreground">quórum não atingido por conta do setor C</strong>, mesmo com 16 respostas no total.
                </p>
              </span>
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {consideradas} de {minimoTotal} respostas necessárias
          </p>
        </div>
        <Badge variant={atingido ? "default" : "destructive"}>
          {percentual.toFixed(2).replace(".", ",")}% atingido
        </Badge>
      </div>
      <Progress value={Math.min(100, percentual)} />
      {/*
        Detalhamento por GHE/setor — desativado por enquanto, pode voltar.
        const ghes = Object.entries(data.respostas_por_ghe ?? {});
        {ghes.map(([gheName, ghe]) => (
          <div key={gheName} className="mt-3">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{gheName}</p>
            <div className="overflow-hidden rounded-md border border-border">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1 text-left font-medium">Setor</th>
                    <th className="px-2 py-1 text-right font-medium">Respostas</th>
                    <th className="px-2 py-1 text-right font-medium">Mínimo</th>
                    <th className="px-2 py-1 text-right font-medium">Considerado</th>
                    <th className="px-2 py-1 text-center font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ghe.setores.map((s) => (
                    <tr key={s.setor} className="border-t border-border">
                      <td className="px-2 py-1">{s.setor}</td>
                      <td className="px-2 py-1 text-right">{s.respostas}</td>
                      <td className="px-2 py-1 text-right">{s.minimo_requerido}</td>
                      <td className="px-2 py-1 text-right">{Math.min(s.respostas, s.minimo_requerido)}</td>
                      <td className="px-2 py-1 text-center">
                        <Badge variant={s.quorum_atingido ? "default" : "muted"}>
                          {s.quorum_atingido ? "ok" : "pendente"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      */}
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
  pesquisaItems = [],
}: Props) {
  const quorum = selected ? quorumProgress(selected) : { value: 0, label: "-" };
  const quorumDataByCopsoqId = useMemo(() => {
    const map = new Map<string, QuorumData>();
    pesquisaItems.forEach((item) => {
      if (item.quorumData) map.set(item.id, item.quorumData);
    });
    return map;
  }, [pesquisaItems]);
  const flowCopsoqPhase = flowTree?.demands.find((demand) => demand.currentCopsoqPhase)?.currentCopsoqPhase ?? null;
  const displayedCopsoqPhase = selected?.statusCopsoq || flowCopsoqPhase || null;
  const rootCardId = selected?.rootCardId || flowTree?.demands.flatMap((demand) => demand.rootCardIds)[0] || null;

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

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Card className="shadow-none">
            <CardContent className="p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Serviço</p>
              <p className="mt-1 text-lg font-semibold">{flowTree?.servicePackageLabel ?? selected.servicePackageLabel}</p>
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
            </CardContent>
          </Card>
        </div>

        <Card className="mt-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Roadmap unificado</CardTitle>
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
                  const demandQuorum = demand.copsoqCardIds
                    .map((id) => quorumDataByCopsoqId.get(id))
                    .find((data): data is QuorumData => Boolean(data));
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
                          {demandQuorum ? (
                            <QuorumPanel data={demandQuorum} />
                          ) : demand.copsoqCardIds.length > 0 ? (
                            <div className="mt-3 rounded-md border border-dashed border-border bg-muted/20 p-3 text-[11px] text-muted-foreground">
                              <p className="font-semibold uppercase tracking-wide">Quórum da pesquisa</p>
                              <p className="mt-1">
                                Dados de quórum ainda não disponíveis para a pesquisa{" "}
                                {demand.copsoqCardIds.join(", ")}.
                              </p>
                            </div>
                          ) : null}
                        </AccordionContent>
                      </Card>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            </div>
          </CardContent>
        </Card>

        <div className="mt-3">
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
