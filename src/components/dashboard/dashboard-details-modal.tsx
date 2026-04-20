import { useMemo, useState } from "react";

import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { cn } from "@/src/lib/utils";
import type { AuditData, DashboardRow, TraceNode } from "@/src/types/dashboard";

type Props = {
  selected: DashboardRow | null;
  onClose: () => void;
  selectedAudit: AuditData | null;
  auditLoadingCardId: string | null;
  auditError: string | null;
  formatDays: (value: number | null) => string;
  renderTraceNodes: TraceNode[];
};

function semaforoDotClass(color: DashboardRow["operational"]["stepper"][number]["semaforo"]) {
  if (color === "verde") return "bg-primary";
  if (color === "amarelo") return "bg-secondary";
  if (color === "vermelho") return "bg-destructive";
  return "bg-muted-foreground";
}

function riskClasses(risk: "ok" | "warning" | "critical") {
  if (risk === "critical") return "bg-destructive/70";
  if (risk === "warning") return "bg-secondary";
  return "bg-primary";
}

function nodeClass(status: TraceNode["status"]) {
  if (status === "critical") return "border-destructive/50 bg-destructive/10 text-destructive";
  if (status === "warning") return "border-secondary/50 bg-secondary/20 text-foreground";
  if (status === "ok") return "border-primary/40 bg-primary/10 text-foreground";
  return "border-border bg-card text-card-foreground";
}

export function DashboardDetailsModal({
  selected,
  onClose,
  selectedAudit,
  auditLoadingCardId,
  auditError,
  formatDays,
  renderTraceNodes,
}: Props) {
  const [traceModal, setTraceModal] = useState<TraceNode | null>(null);
  const selectedAuditCurrent = selectedAudit?.items.find((item) => item.isCurrent) ?? null;
  const selectedAuditCurrentDays = selectedAuditCurrent?.days ?? null;
  const selectedAgingMismatch =
    selected &&
    selectedAuditCurrentDays !== null &&
    selected.agingDias !== null &&
    Math.abs(selectedAuditCurrentDays - selected.agingDias) >= 1;

  const selectedParentInAgendamento = selected ? (selected.faseAtual || "").toLowerCase().includes("agend") : false;
  const selectedPesquisaBloqueando =
    selectedParentInAgendamento && selected ? selected.quorumAtingido !== true : false;
  const selectedFlowSteps = useMemo(() => {
    if (!selected) return [];
    return [
      {
        id: "kickoff",
        label: "Kick-off",
        done: selected.operational.stepper[0]?.status === "concluido",
        current: selected.operational.stepper[0]?.status === "em_andamento",
      },
      {
        id: "visita",
        label: "Agendamento de Visita",
        done: selected.operational.stepper[1]?.status === "concluido",
        current: selectedParentInAgendamento,
      },
      {
        id: "pesquisa",
        label: "Pesquisa COPSOQ",
        done: selected.quorumAtingido === true,
        current: selected.quorumAtingido !== true,
      },
      {
        id: "laudo",
        label: "Laudo AEP",
        done: selected.operational.stepper[3]?.status === "concluido",
        current: selected.operational.stepper[3]?.status === "em_andamento",
      },
      {
        id: "pgr",
        label: "PGR/Aprovação",
        done: selected.operational.stepper[4]?.status === "concluido",
        current: selected.operational.stepper[4]?.status === "em_andamento",
      },
    ];
  }, [selected, selectedParentInAgendamento]);

  if (!selected) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="h-[92vh] w-full max-w-[1720px] overflow-y-auto rounded-lg border border-border bg-card p-6 text-card-foreground shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">{selected.empresa}</h2>
              <p className="text-sm text-muted-foreground">Rastreabilidade e auditoria por etapa</p>
            </div>
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Dados do Cliente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p><strong>Tier:</strong> {selected.tier || "-"}</p>
                <p><strong>Squad:</strong> {selected.squad || "-"}</p>
                <p><strong>Gestor da Conta:</strong> {selected.gestorConta}</p>
                <p><strong>Responsável pela Elaboração:</strong> {selected.responsavelElaboracao || "-"}</p>
                <p><strong>Ativos ADM/OP:</strong> {selected.ativosAdm || "-"} / {selected.ativosOp || "-"}</p>
                <p><strong>Lead Time:</strong> {selected.leadTimeTotalDays} dias</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Links</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  <strong>Quadro de Ativos NR1:</strong>{" "}
                  {selected.quadroAtivosNr1 ? (
                    <a className="text-primary underline" href={selected.quadroAtivosNr1} target="_blank" rel="noreferrer">
                      Abrir
                    </a>
                  ) : "-"}
                </p>
                <p>
                  <strong>Relatório AEP:</strong>{" "}
                  {selected.relatorioAep ? (
                    <a className="text-primary underline" href={selected.relatorioAep} target="_blank" rel="noreferrer">
                      Abrir
                    </a>
                  ) : "-"}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Onde o Card Está (Sequência)</CardTitle>
              <CardDescription>Leitura linear do fluxo com dependências do card pai e da pesquisa.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-md border border-border bg-background px-3 py-2 text-sm">
                <p>
                  <strong>Fase atual do card pai:</strong> {selected.faseAtual || "-"} ({formatDays(selected.agingDias)})
                </p>
                {selectedParentInAgendamento ? (
                  <p className={cn("mt-1", selectedPesquisaBloqueando ? "text-destructive" : "text-muted-foreground")}>
                    {selectedPesquisaBloqueando
                      ? "Dependência ativa: Pesquisa COPSOQ ainda não liberou o avanço. O card pai pode ficar parado em Agendamento."
                      : "Pesquisa COPSOQ liberada. O card pai está em Agendamento por janela/execução de visita."}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {selectedFlowSteps.map((step, idx) => (
                  <div key={step.id} className="contents">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-md border px-2 py-1",
                        step.done && "border-primary/40 bg-primary/10 text-primary",
                        !step.done && step.current && "border-secondary/50 bg-secondary/20 text-foreground",
                        !step.done && !step.current && "border-border bg-muted text-muted-foreground",
                      )}
                    >
                      {idx + 1}. {step.label}
                    </span>
                    {idx < selectedFlowSteps.length - 1 ? <span className="text-muted-foreground">→</span> : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Histórico de Movimentação</CardTitle>
              <CardDescription>
                Total (Start - Hoje): {selectedAudit?.totalDaysFromStart ?? "-"} dias
                {selectedAudit?.waitUntilVisitDays !== null
                  ? ` · Espera planejada até visita: ${selectedAudit?.waitUntilVisitDays} dias`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {auditLoadingCardId === selected.id ? <p className="text-sm text-muted-foreground">Carregando linha do tempo...</p> : null}
              {auditError ? <p className="text-sm text-destructive">{auditError}</p> : null}
              {selectedAudit?.urgentTechnicalDelay ? (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive">
                  URGENTE: ATRASO TÉCNICO
                </p>
              ) : null}
              {selectedAuditCurrent ? (
                <div
                  className={cn(
                    "rounded-md border px-2 py-1 text-xs",
                    selectedAgingMismatch
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : "border-border bg-muted/40 text-muted-foreground",
                  )}
                >
                  Aging fase atual (tabela): {formatDays(selected.agingDias)} | Aging fase atual (auditoria):{" "}
                  {selectedAuditCurrent.phaseName} ({selectedAuditCurrent.days}d)
                </div>
              ) : null}
              {selectedAudit ? (
                <>
                  <div className="flex min-h-10 overflow-hidden rounded-md border border-border bg-muted">
                    {selectedAudit.items.map((item) => (
                      <div
                        key={`${item.phaseName}-${item.firstTimeIn || "na"}`}
                        className={cn("min-w-2", riskClasses(item.risk), item.isCurrent && "ring-1 ring-ring")}
                        style={{ flexGrow: Math.max(item.days, 1) }}
                        title={`${item.phaseName}: ${item.days} dias`}
                      />
                    ))}
                  </div>
                  <div className="space-y-2">
                    {selectedAudit.items.map((item) => {
                      const pct = Math.round((item.days / Math.max(selectedAudit.totalDaysFromStart, 1)) * 100);
                      return (
                        <div
                          key={`${item.phaseName}-${item.firstTimeIn || "na"}`}
                          className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-sm"
                        >
                          <div className="flex items-center gap-2">
                            <span className={cn("h-2.5 w-2.5 rounded-full", riskClasses(item.risk))} />
                            <span>
                              {item.phaseName}
                              {item.isCurrent ? " (Atual)" : ""}
                            </span>
                          </div>
                          <span className="font-medium">
                            {item.days}d ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Rastreabilidade (Sequência de Execução)</CardTitle>
              <CardDescription>Clique no item para ver a fórmula e a origem do KPI.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 rounded-md border border-border p-3">
                <div className="grid gap-2">
                  {renderTraceNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setTraceModal(node)}
                      className={cn(
                        "w-full rounded-md border px-3 py-2 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        nodeClass(node.status),
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold">{node.label}</p>
                        <span className="text-xs text-muted-foreground">Etapa {node.level}</span>
                      </div>
                      <p className="text-xs opacity-90">{node.value}</p>
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Semáforo por Etapa</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {selected.operational.stepper.map((step) => (
                <div key={step.key} className="flex items-center gap-2 text-sm">
                  <span className={cn("h-2.5 w-2.5 rounded-full", semaforoDotClass(step.semaforo))} />
                  <span>
                    {step.label}: {step.status.replace("_", " ")}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {traceModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-xl">
            <CardHeader>
              <CardTitle>{traceModal.label}</CardTitle>
              <CardDescription>{traceModal.value}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-md border border-border bg-muted/40 p-3">
                <p className="font-medium">Fórmula aplicada</p>
                <p className="text-muted-foreground">{traceModal.formula}</p>
              </div>
              <div className="rounded-md border border-border bg-muted/40 p-3">
                <p className="font-medium">Interpretação</p>
                <p className="text-muted-foreground">
                  {traceModal.status === "critical" &&
                    "Este nó está com criticidade alta e pode indicar gargalo no fluxo."}
                  {traceModal.status === "warning" &&
                    "Este nó merece atenção porque já ultrapassa o comportamento esperado."}
                  {traceModal.status === "ok" && "Este nó está dentro de um intervalo saudável no fluxo."}
                  {traceModal.status === "neutral" &&
                    "Este nó é estrutural para contexto e rastreabilidade do projeto."}
                </p>
              </div>
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setTraceModal(null)}>
                  Fechar
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </>
  );
}

