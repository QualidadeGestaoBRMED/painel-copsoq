"use client";

import { Check } from "lucide-react";

import { BarraAnimada } from "@/src/components/cliente/cliente-motion";
import { plural, respostasFaltando } from "@/src/components/cliente/cliente-status";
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

// Participação mínima na linha da lista. Com a coleta aberta, diz o que falta;
// encerrada, só registra como ficou — não há mais resposta a buscar.
export function ParticipacaoCelula({ pesquisa }: { pesquisa: ClientePesquisa }) {
  const quorum = pesquisa.quorum;
  if (!quorum) {
    return (
      <p className="text-xs text-muted-foreground">
        {pesquisa.coletaAberta ? "Aguardando as primeiras respostas" : "Sem dados de participação"}
      </p>
    );
  }

  const faltam = respostasFaltando(pesquisa);
  const ghesOk = quorum.ghes.filter((ghe) => ghe.atingido).length;
  const ghesLabel = quorum.ghes.length > 0 ? `${ghesOk} de ${quorum.ghes.length} GHEs completos` : null;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-3">
        <BarraAnimada
          className="h-2 flex-1"
          value={quorum.percentual}
          indicatorClassName={quorum.atingido || !pesquisa.coletaAberta ? "bg-primary" : "bg-secondary"}
        />
        <span className={cn("w-10 text-right text-sm font-semibold tabular-nums", quorum.atingido && "text-primary")}>
          {quorum.percentual}%
        </span>
      </div>
      <p className="mt-1.5 truncate text-xs text-muted-foreground">
        {quorum.atingido ? (
          <span className="inline-flex items-center gap-1 font-medium text-primary">
            <Check className="h-3 w-3" strokeWidth={3} />
            Participação mínima atingida
          </span>
        ) : faltam !== null ? (
          <>
            <span className="font-medium text-foreground">Faltam {plural(faltam, "resposta", "respostas")}</span>
            {ghesLabel ? ` · ${ghesLabel}` : null}
          </>
        ) : (
          <>
            <span className="font-medium text-foreground">Coleta encerrada</span>
            {ghesLabel ? ` · ${ghesLabel}` : null}
          </>
        )}
      </p>
    </div>
  );
}
