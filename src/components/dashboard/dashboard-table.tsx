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
  const displayTagsForRow = (row: DashboardRow) => {
    const seen = new Set<string>();
    return (row.etiqueta ?? "")
      .split(/[;,|]/)
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0)
      .map((tag) => (normalizeText(tag).startsWith("nr1") ? "NR1" : tag))
      .filter((tag) => {
        const key = normalizeText(tag);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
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
              {rows.map((row) => {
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
                        {displayTagsForRow(row)
                          .map((tag) => (
                            <span
                              key={`${row.id}-${tag}`}
                              className={cn(
                                "rounded-md border px-2 py-0.5 text-xs",
                                normalizeText(tag).includes("esocial")
                                  ? "border-primary/40 bg-primary/10 text-primary"
                                  : "border-border bg-muted text-foreground",
                              )}
                            >
                              {tag}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap gap-1">
                        {statusSteps.map((step, idx) => (
                          <span
                            key={step.key}
                            className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs", semaforoClass(step.semaforo))}
                          >
                            {idx + 1}. {step.label}
                          </span>
                        ))}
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
      </CardContent>
    </Card>
  );
}
