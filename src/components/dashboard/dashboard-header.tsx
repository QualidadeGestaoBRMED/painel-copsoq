import { cn } from "@/src/lib/utils";
import type { ConnectionStatus } from "@/src/types/dashboard";

type Props = {
  connection: { status: ConnectionStatus; message: string };
  loading: boolean;
  syncLabel: string;
  lastUpdatedAt: string | null;
};

export function DashboardHeader({ connection, loading, syncLabel, lastUpdatedAt }: Props) {
  // Horário vem do snapshot salvo no banco ou da última sincronização concluída no navegador.
  const lastUpdateLabel = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleString("pt-BR")
    : "aguardando primeira carga";

  return (
    <header className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-8 sm:gap-10">
          <img
            src="/marca-principal-cor-small.png"
            alt="BR MED Saúde Corporativa"
            className="h-10 w-auto sm:h-11"
          />
          <div className="min-w-0 sm:pl-2">
            <p className="text-lg font-semibold text-foreground sm:text-xl">Painel NR-01</p>
            <p className="text-sm text-muted-foreground">
              Gestão por exceção com rastreabilidade.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Mostra ao usuário a idade operacional dos dados sem exigir botão manual de sync. */}
          <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-1 text-xs text-muted-foreground">
            Última atualização: {lastUpdateLabel}
          </span>
          {/* Mensagem curta de saúde: banco, Pipefy ou atualização em background. */}
          <span
            className={cn(
              "inline-flex items-center rounded-md border px-2 py-1 text-xs",
              connection.status === "connected" && "border-primary/40 bg-primary/10 text-primary",
              connection.status === "degraded" && "border-secondary/50 bg-secondary/20 text-foreground",
              connection.status === "error" && "border-destructive/50 bg-destructive/10 text-destructive",
              connection.status === "idle" && "border-border bg-muted text-muted-foreground",
            )}
          >
            {connection.message}
          </span>
          {/* Só aparece durante uma carga ativa; fora disso o painel fica em modo automático silencioso. */}
          {loading ? (
            <span
              className={cn(
                "inline-flex items-center rounded-md border px-2 py-1 text-xs",
                "border-primary/40 bg-primary/10 text-primary animate-pulse [animation-duration:2.4s] [animation-timing-function:ease-in-out]",
              )}
            >
              {syncLabel}
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
