import { Card, CardContent } from "@/src/components/ui/card";
import { cn } from "@/src/lib/utils";
import type { DashboardRow } from "@/src/types/dashboard";

type Props = {
  rows: DashboardRow[];
  onOpenRow: (row: DashboardRow) => void;
  semaforoClass: (color: DashboardRow["operational"]["stepper"][number]["semaforo"]) => string;
  formatDays: (value: number | null) => string;
  formatDate: (value: string | null) => string;
  normalizeText: (value: string | null | undefined) => string;
};

export function DashboardTable({
  rows,
  onOpenRow,
  semaforoClass,
  formatDays,
  formatDate,
  normalizeText,
}: Props) {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Status Global</th>
                <th className="px-4 py-3">Prazo</th>
                <th className="px-4 py-3">Pesquisa</th>
                <th className="px-4 py-3">Prazos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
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
                          Tier {row.tier}
                        </span>
                      ) : null}
                      {row.squad ? (
                        <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs">{row.squad}</span>
                      ) : null}
                      {(row.etiqueta ?? "")
                        .split(/[;,|]/)
                        .map((tag) => tag.trim())
                        .filter((tag) => tag.length > 0)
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
                      {row.operational.stepper.map((step, idx) => (
                        <span
                          key={step.key}
                          className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs", semaforoClass(step.semaforo))}
                        >
                          {idx + 1}. {step.label}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Fase atual: {row.faseAtual || "-"} ({formatDays(row.agingDias)})
                    </p>
                    {row.esperaAteVisitaDias !== null && normalizeText(row.faseAtual).includes("agend") ? (
                      <p className="text-xs text-muted-foreground">
                        Espera até visita: {row.esperaAteVisitaDias} dias
                      </p>
                    ) : null}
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
                  <td className="px-4 py-3 align-top text-xs">
                    <p>Status: {row.statusCopsoq || "Sem card filho"}</p>
                    <p className="mt-1">
                      Quórum: {row.quorumAtingido === null ? "-" : row.quorumAtingido ? "Atingido" : "Pendente"}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top text-xs">
                    <p>Entrega AEP</p>
                    <p className={cn("font-medium", row.aepAtrasado && "text-destructive")}>
                      {formatDate(row.entregaPrevistaAep)}
                    </p>
                    {row.aepAtrasado ? <p className="text-destructive">Em atraso</p> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

