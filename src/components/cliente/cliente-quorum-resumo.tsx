"use client";

import { BarraAnimada } from "@/src/components/cliente/cliente-motion";
import { cn } from "@/src/lib/utils";
import type { ClientePesquisa } from "@/src/types/cliente";

// Etapas da pesquisa em pontos: dá a posição sem ocupar a linha com rótulos.
export function PesquisaFaseMini({ pesquisa }: { pesquisa: ClientePesquisa }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1" aria-hidden="true">
        {pesquisa.etapas.map((etapa) => (
          <span
            key={etapa.id}
            className={cn(
              "h-1.5 w-5 rounded-full",
              etapa.status === "concluida" && "bg-primary",
              etapa.status === "atual" && "bg-secondary",
              etapa.status === "pendente" && "bg-muted",
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 truncate text-sm font-medium">{pesquisa.faseLabel}</p>
    </div>
  );
}

// Quórum de participação na linha da lista: barra e percentual, e embaixo só o estado
// da coleta. O detalhe por GHE fica no modal.
export function ParticipacaoCelula({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const quorum = pesquisa.quorum;
  if (!quorum) {
    return (
      <p className="text-xs text-muted-foreground">
        {pesquisa.coletaAberta ? "Aguardando as primeiras respostas" : "Sem dados de participação"}
      </p>
    );
  }

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <BarraAnimada
          className="h-2.5 flex-1"
          value={quorum.percentual}
          indicatorClassName={quorum.atingido || !pesquisa.coletaAberta ? "bg-primary" : "bg-secondary"}
        />
        <span className="w-10 text-right text-sm font-medium tabular-nums">{quorum.percentual}%</span>
      </div>
      <p className={cn("mt-1.5 truncate text-xs font-medium", quorum.atingido ? "text-primary" : "text-foreground")}>
        {quorum.atingido ? "Quórum atingido" : pesquisa.coletaAberta ? "Coleta em andamento" : "Coleta finalizada"}
      </p>
    </div>
  );
}
