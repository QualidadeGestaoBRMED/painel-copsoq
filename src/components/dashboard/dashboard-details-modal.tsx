import { useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { ChevronDown, Send, TriangleAlert, X } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/src/components/ui/accordion";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { Progress } from "@/src/components/ui/progress";
import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import { pipefyCardUrl } from "@/src/core/utils/pipefy";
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

const STAGE_STYLE: Record<FlowStageStatus, { label: string; dot: string; statusDot: string; statusText: string }> = {
  done: { label: "concluído", dot: "border-primary bg-primary", statusDot: "bg-primary", statusText: "text-primary" },
  current: { label: "atual", dot: "border-secondary bg-secondary", statusDot: "bg-secondary", statusText: "text-foreground" },
  pending: { label: "pendente", dot: "border-border bg-card", statusDot: "bg-muted-foreground/40", statusText: "text-muted-foreground" },
};

const statusLabel = (status: FlowStageStatus) => STAGE_STYLE[status].label;
const stageDotClass = (status: FlowStageStatus) => STAGE_STYLE[status].dot;

// Estado como "dot + texto" no lugar de badge-pílula: menos retângulos
// concorrendo com os cards e chips do modal.
function StatusText({ dot, text, label }: { dot: string; text: string; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", text)}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot)} />
      {label}
    </span>
  );
}

function normalizeMatchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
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

// Nomes de fase vêm do Pipefy com o sufixo "(Segurança do Trabalho)"; abreviar
// para "(ST)" evita quebras de linha nos espaços apertados do modal.
function shortPhase(value: string) {
  return value.replace(/\(segurança do trabalho\)/gi, "(ST)");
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
  return `Roadmap: ${roadmap} · COPSOQ: ${copsoq}`;
}

function IdLink({ label, id }: { label: string; id: string }) {
  return (
    <a
      className="text-[11px] font-medium text-muted-foreground underline decoration-dotted underline-offset-2 transition-colors hover:text-primary"
      href={pipefyCardUrl(id)}
      target="_blank"
      rel="noreferrer"
      title={`Abrir card ${id} no Pipefy`}
      onClick={(e) => e.stopPropagation()}
    >
      {label}: {id}
    </a>
  );
}

function CopsoqSteps({ stages }: { stages: Nr1FlowStage[] }) {
  return (
    <div className="ml-1 mt-1.5 space-y-0.5 rounded-md bg-muted/30 p-2">
      {stages.map((stage) => (
        <div
          key={stage.id}
          className={cn(
            "flex items-center gap-2 rounded px-2 py-1 text-xs",
            stage.status === "current" && "bg-secondary/20",
          )}
        >
          <span className={cn("h-2 w-2 shrink-0 rounded-full border", stageDotClass(stage.status))} />
          <span className={cn("font-medium", stage.status === "pending" && "text-muted-foreground")}>
            {stage.label}
          </span>
          <span className="ml-auto tabular-nums text-muted-foreground">
            {stage.days !== null ? `${stage.days} dias` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

function StageTimeline({ demand, blocked }: { demand: Nr1FlowDemand; blocked: boolean }) {
  const copsoqCardId = demand.copsoqCardIds[0] ?? null;
  const copsoqActive = demand.copsoqStages.some((stage) => stage.status === "current");
  // Sub-etapas do COPSOQ só abrem sozinhas quando ainda importam (bloqueio ou
  // pesquisa em andamento); COPSOQ finalizado fica recolhido para não poluir.
  const [copsoqOpen, setCopsoqOpen] = useState(blocked || copsoqActive);

  return (
    <ol className="space-y-1">
      {demand.roadmapStages.map((stage, index) => {
        const stageBlocked = blocked && stage.id === "pesquisa";
        const isPesquisa = stage.id === "pesquisa";
        const hasCopsoq = isPesquisa && demand.copsoqStages.length > 0;
        return (
          <li key={stage.id} className="relative pl-8">
            {index < demand.roadmapStages.length - 1 ? (
              <span className="absolute -bottom-1 left-[11px] top-7 w-px bg-border" />
            ) : null}
            <span
              className={cn(
                "absolute left-1 top-[10px] h-4 w-4 rounded-full border-2",
                stageDotClass(stage.status),
              )}
            />
            <div
              className={cn(
                "flex flex-wrap items-center gap-2 rounded-md px-3 py-2",
                stage.status === "current" && "bg-secondary/20",
              )}
            >
              <span className={cn("text-sm font-medium", stage.status === "pending" && "text-muted-foreground")}>
                {stage.label}
              </span>
              {isPesquisa && copsoqCardId ? <IdLink label="Pesquisa" id={copsoqCardId} /> : null}
              {stageBlocked ? <span className="text-xs font-medium text-destructive">bloqueado</span> : null}
              {isPesquisa && copsoqCardId ? (
                <Link
                  href={`/reenvio?cardId=${copsoqCardId}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Abrir reenvio desta pesquisa"
                  className="inline-flex items-center gap-1 rounded-md border border-primary px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/5 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Send className="h-3 w-3" />
                  Reenviar
                </Link>
              ) : null}
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {stage.days !== null ? `${stage.days} dias` : ""}
              </span>
              {hasCopsoq ? (
                <button
                  type="button"
                  aria-expanded={copsoqOpen}
                  onClick={() => setCopsoqOpen((open) => !open)}
                  className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-primary transition-color  s hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  COPSOQ
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", copsoqOpen && "rotate-180")} />
                </button>
              ) : null}
            </div>
            {hasCopsoq && copsoqOpen ? <CopsoqSteps stages={demand.copsoqStages} /> : null}
          </li>
        );
      })}
    </ol>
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
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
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
        <p className={cn("text-lg font-bold leading-none tabular-nums", atingido ? "text-primary" : "text-foreground")}>
          {Math.round(percentual)}%
        </p>
      </div>
      <Progress className="mt-2 h-1.5" value={Math.min(100, percentual)} />
      <div className="mt-3 space-y-3">
        {Object.entries(data.respostas_por_ghe ?? {}).map(([gheName, ghe]) => (
          <div key={gheName}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{gheName}</p>
            <div className="mt-1.5 space-y-2">
              {ghe.setores.map((s) => {
                const setorPercentual = s.minimo_requerido > 0
                  ? (Math.min(s.respostas, s.minimo_requerido) / s.minimo_requerido) * 100
                  : 100;
                return (
                  <div key={s.setor}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium">{s.setor}</span>
                      <span className={cn("tabular-nums", s.quorum_atingido ? "font-semibold text-primary" : "text-muted-foreground")}>
                        {Math.round(setorPercentual)}%
                      </span>
                    </div>
                    <Progress
                      className="mt-1 h-1.5"
                      value={setorPercentual}
                      indicatorClassName={s.quorum_atingido ? "bg-primary" : "bg-amber-400"}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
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
  const rootCardId = selected?.rootCardId || flowTree?.demands.flatMap((demand) => demand.rootCardIds)[0] || null;

  // Abre por padrão a demanda que pede atenção (bloqueada, atrasada ou em
  // andamento) para o usuário não precisar caçar onde está o problema.
  const defaultOpenDemand = useMemo(() => {
    const demands = flowTree?.demands ?? [];
    const active = demands.find(
      (demand) =>
        demand.status === "current" ||
        isCopsoqBlocking(demand) ||
        delayReasonsForDemand(demand, jornadaStatus?.statusJornadaMotivo).length > 0,
    );
    return (active ?? demands[0])?.type ?? null;
  }, [flowTree, jornadaStatus]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, onClose]);

  if (!selected) return null;

  const metaItems = [
    { label: "Serviço", value: flowTree?.servicePackageLabel ?? selected.servicePackageLabel },
    { label: "Tier", value: selected.tier || "-" },
    { label: "Squad", value: selected.squad || "-" },
    { label: "Gestor", value: selected.gestorConta || "-" },
    { label: "Responsável", value: selected.responsavelElaboracao || "-" },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalhes de ${selected.empresa}`}
        className="max-h-[88vh] w-full max-w-6xl overflow-y-auto rounded-lg border border-border bg-card text-card-foreground shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-card px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{flowTree?.title ?? selected.empresa}</h2>
              {rootCardId ? <IdLink label="Card" id={rootCardId} /> : null}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Grupo: {flowTree?.group ?? selected.grupoEmpresa ?? "-"} · Roadmap NR-01 + COPSOQ
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar detalhes">
            <X className="h-4 w-4" />
          </Button>
        </header>

        <div className="flex flex-wrap gap-x-8 gap-y-3 border-b border-border bg-muted/30 px-5 py-3">
          {metaItems.map((item) => (
            <div key={item.label}>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{item.label}</p>
              <p className="mt-0.5 text-sm font-medium">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="px-5 py-4">
          <section className="min-w-0">
            <h3 className="text-base font-semibold">Roadmap unificado</h3>
            {(flowTree?.demands ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Sem demandas mapeadas para este card.</p>
            ) : (
              <Accordion
                key={selected.id}
                defaultValue={defaultOpenDemand ? [defaultOpenDemand] : []}
                className="mt-3 space-y-3"
              >
                {(flowTree?.demands ?? []).map((demand, index) => {
                  const blocked = isCopsoqBlocking(demand);
                  const delayReasons = delayReasonsForDemand(demand, jornadaStatus?.statusJornadaMotivo);
                  const delayed = delayReasons.length > 0;
                  const demandQuorum = demand.copsoqCardIds
                    .map((id) => quorumDataByCopsoqId.get(id))
                    .find((data): data is QuorumData => Boolean(data));
                  const status = blocked
                    ? { dot: "bg-destructive", text: "text-destructive", label: "COPSOQ bloqueando" }
                    : delayed
                      ? {
                          dot: "bg-destructive",
                          text: "text-destructive",
                          label: demand.status === "done" ? "concluído com atraso" : "atrasado",
                        }
                      : {
                          dot: STAGE_STYLE[demand.status].statusDot,
                          text: STAGE_STYLE[demand.status].statusText,
                          label: statusLabel(demand.status),
                        };
                  return (
                    <AccordionItem key={demand.type} value={demand.type} disabled={demand.status === "pending" && !demand.planned}>
                      <Card className="overflow-hidden rounded-md shadow-none">
                        <AccordionTrigger className="px-4 py-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                                {index + 1}
                              </span>
                              <span className="text-base font-semibold leading-none">{demand.label}</span>
                              {demand.executionCardIds[0] ? <IdLink label="Card" id={demand.executionCardIds[0]} /> : null}
                              <StatusText dot={status.dot} text={status.text} label={status.label} />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {shortPhase(demandSummary(demand))} · {demand.planned ? "previsto no serviço" : "evidência encontrada"}
                            </p>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="border-t border-border px-4 pb-4 pt-3">
                          {delayed || blocked ? (
                            <div className="mb-3 flex items-start gap-2.5 rounded-md bg-muted/40 px-3 py-2.5">
                              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                              <div className="space-y-0.5 text-xs text-muted-foreground">
                                <p className="font-semibold text-foreground">
                                  {delayed
                                    ? demand.status === "done"
                                      ? "Concluído com atraso"
                                      : "Atrasado"
                                    : "COPSOQ segurando o avanço"}
                                </p>
                                {delayReasons.map((reason) => (
                                  <p key={reason}>{shortPhase(formatDelayReason(reason))}</p>
                                ))}
                                {blocked ? (
                                  <p>A pesquisa COPSOQ ainda segura o avanço do Roadmap. {quorum.label}.</p>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                          <StageTimeline demand={demand} blocked={blocked} />
                          {demandQuorum ? (
                            <QuorumPanel data={demandQuorum} />
                          ) : demand.copsoqCardIds.length > 0 ? (
                            <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                              Quórum ainda não disponível para a pesquisa {demand.copsoqCardIds.join(", ")}.
                            </p>
                          ) : null}
                        </AccordionContent>
                      </Card>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
