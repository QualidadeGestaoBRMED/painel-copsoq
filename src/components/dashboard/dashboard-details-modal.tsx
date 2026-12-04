import { useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";

import { ChevronDown, EllipsisVertical, Send, TriangleAlert, Users, X } from "lucide-react";

import { QuorumLivePanel } from "@/src/components/dashboard/quorum-live-panel";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/src/components/ui/accordion";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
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
  /** Chamado antes de sair para /participantes ou /reenvio: a página salva o que restaurar. */
  onLeaveToPesquisaRoute?: () => void;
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
  const copsoq = demand.copsoqCount > 0 ? (demand.currentCopsoqPhase ?? "sem fase atual") : "sem card de questionário";
  return `Roadmap: ${roadmap} · Questionário: ${copsoq}`;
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

// Mesma gramática do roadmap acima (linha vertical, marcador na linha, dias à
// direita) num grau menor: as sub-etapas são a continuação daquela fase, e a
// caixa cinza que elas tinham antes as lia como um bloco de outra natureza. O
// tamanho menor é o que mantém a hierarquia visível sem trocar a linguagem.
function CopsoqSteps({ stages }: { stages: Nr1FlowStage[] }) {
  return (
    <ol className="mt-1 space-y-0.5">
      {stages.map((stage, index) => (
        <li key={stage.id} className="relative pl-7">
          {index < stages.length - 1 ? (
            <span className="absolute -bottom-0.5 left-[7px] top-6 w-px bg-border" />
          ) : null}
          <span
            className={cn(
              "absolute left-1 top-[9px] h-3 w-3 rounded-full border-2",
              stageDotClass(stage.status),
            )}
          />
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-md px-3 py-1.5 text-xs",
              stage.status === "current" && "bg-secondary/20",
            )}
          >
            <span className={cn("font-medium", stage.status === "pending" && "text-muted-foreground")}>
              {stage.label}
            </span>
            <span className="ml-auto tabular-nums text-muted-foreground">
              {stage.days !== null ? `${stage.days} dias` : ""}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Reenvio e participantes ficam na mesma aba: as duas rotas são continuação do
// que o operador está fazendo aqui, e o "Voltar" de lá recompõe este modal a
// partir do snapshot que o clique grava. Ctrl/cmd+clique ainda abre em nova aba,
// e nesse caso o snapshot salvo é só descartado no próximo retorno.
//
// As duas viviam soltas na linha da fase, competindo em peso visual com o nome
// dela e com o próprio card do Pipefy. Recolhidas atrás do "...", no fim da
// linha, a leitura da esquerda para a direita volta a ser fase → dias → ação, e
// o menu abre alinhado pela direita porque ali a borda do card está a poucos
// pixels.
//
// O ícone é o "..." vertical, e não um lápis ou uma engrenagem: nenhum dos três
// itens edita nem configura nada — dois navegam e um expande. O "..." é o que
// promete só o que o menu entrega, "há mais ações aqui".
function PesquisaAcoesMenu({
  cardId,
  expandido,
  onToggleExpandir,
  onLeaveToPesquisaRoute,
}: {
  cardId: string;
  expandido: boolean | null;
  onToggleExpandir: () => void;
  onLeaveToPesquisaRoute?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    // Escape na captura, e parando a propagação: o modal escuta a mesma tecla no
    // window, e sem isso fechar o menu fecharia a tela inteira atrás dele.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const itemClass =
    "flex items-center gap-2 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Ações da pesquisa"
        title="Ações da pesquisa"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((current) => !current);
        }}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-md border border-primary text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
          open && "bg-primary/10",
        )}
      >
        <EllipsisVertical className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 w-[188px] overflow-hidden rounded-md border border-border bg-popover py-1 shadow-[0px_8px_20px_rgba(25,59,79,0.15)]"
        >
          {/* Expandir também mora aqui, separado por uma linha: quem procura o
              que fazer com a pesquisa acha tudo num lugar. Fica em cima e à parte
              porque é a única ação que não sai da tela — as duas de baixo levam
              para outra rota. */}
          {expandido === null ? null : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  onToggleExpandir();
                }}
                className={cn(itemClass, "w-full text-left")}
              >
                <ChevronDown
                  className={cn("h-3.5 w-3.5 text-primary transition-transform", expandido && "rotate-180")}
                />
                {expandido ? "Recolher etapas" : "Abrir etapas"}
              </button>
              <span className="my-1 block h-px bg-border" />
            </>
          )}
          <Link
            role="menuitem"
            href={`/reenvio?cardId=${cardId}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onLeaveToPesquisaRoute?.();
            }}
            className={itemClass}
          >
            <Send className="h-3.5 w-3.5 text-primary" />
            Reenvio em lote
          </Link>
          <Link
            role="menuitem"
            href={`/participantes?cardId=${cardId}`}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onLeaveToPesquisaRoute?.();
            }}
            className={itemClass}
          >
            <Users className="h-3.5 w-3.5 text-primary" />
            Participantes
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function StageTimeline({
  demand,
  blocked,
  onLeaveToPesquisaRoute,
}: {
  demand: Nr1FlowDemand;
  blocked: boolean;
  onLeaveToPesquisaRoute?: () => void;
}) {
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
              {/* Quem abre as sub-etapas é o nome da fase, com a seta ao lado como
                  sinal de que há algo embaixo — o rótulo "COPSOQ" que fazia isso
                  antes ficava no canto oposto da linha, nomeando de novo o que a
                  fase já nomeia, e não dizia que era ele o que expandia. Fase sem
                  sub-etapa continua texto, não botão: não há o que abrir. */}
              {hasCopsoq ? (
                <button
                  type="button"
                  aria-expanded={copsoqOpen}
                  title={copsoqOpen ? "Recolher as etapas da pesquisa" : "Abrir as etapas da pesquisa"}
                  onClick={() => setCopsoqOpen((open) => !open)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    stage.status === "pending" && "text-muted-foreground",
                  )}
                >
                  {stage.label}
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-muted-foreground transition-transform",
                      copsoqOpen && "rotate-180",
                    )}
                  />
                </button>
              ) : (
                <span className={cn("text-sm font-medium", stage.status === "pending" && "text-muted-foreground")}>
                  {stage.label}
                </span>
              )}
              {isPesquisa && copsoqCardId ? <IdLink label="Pesquisa" id={copsoqCardId} /> : null}
              {stageBlocked ? <span className="text-xs font-medium text-destructive">bloqueado</span> : null}
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {stage.days !== null ? `${stage.days} dias` : ""}
              </span>
              {isPesquisa && copsoqCardId ? (
                <PesquisaAcoesMenu
                  cardId={copsoqCardId}
                  expandido={hasCopsoq ? copsoqOpen : null}
                  onToggleExpandir={() => setCopsoqOpen((open) => !open)}
                  onLeaveToPesquisaRoute={onLeaveToPesquisaRoute}
                />
              ) : null}
            </div>
            {hasCopsoq && copsoqOpen ? <CopsoqSteps stages={demand.copsoqStages} /> : null}
          </li>
        );
      })}
    </ol>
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
  onLeaveToPesquisaRoute,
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
              Grupo: {flowTree?.group ?? selected.grupoEmpresa ?? "-"} · Roadmap NR-01 + Questionário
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
                  const demandQuorumEntry = demand.copsoqCardIds
                    .map((id) => ({ id, data: quorumDataByCopsoqId.get(id) }))
                    .find((entry): entry is { id: string; data: QuorumData } => Boolean(entry.data));
                  const quorumCardId = demandQuorumEntry?.id ?? demand.copsoqCardIds[0] ?? null;
                  const status = blocked
                    ? { dot: "bg-destructive", text: "text-destructive", label: "Questionário bloqueando" }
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
                                    : "Questionário segurando o avanço"}
                                </p>
                                {delayReasons.map((reason) => (
                                  <p key={reason}>{shortPhase(formatDelayReason(reason))}</p>
                                ))}
                                {blocked ? (
                                  <p>O questionário ainda segura o avanço do Roadmap. {quorum.label}.</p>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                          <StageTimeline
                            demand={demand}
                            blocked={blocked}
                            onLeaveToPesquisaRoute={onLeaveToPesquisaRoute}
                          />
                          {quorumCardId ? (
                            <QuorumLivePanel cardId={quorumCardId} initialData={demandQuorumEntry?.data ?? null} />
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
