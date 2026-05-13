"use client";

import { HoverTooltip } from "@/src/components/ui/hover-tooltip";

type Props = {
  title: string;
  description: string;
  formula: string;
  dataSource: string;
  emptyState: string;
};

// Wrapper específico do KPI: ícone "i" como trigger + bloco padrão título/descrição/fórmula.
export function KpiInfoTooltip({ title, description, formula, dataSource, emptyState }: Props) {
  return (
    <HoverTooltip
      side="center"
      width={288}
      trigger={
        <button
          type="button"
          aria-label={`Detalhes do indicador ${title}`}
          className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border/80 bg-background/70 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          i
        </button>
      }
    >
      <span className="block font-semibold text-foreground">{title}</span>
      <span className="mt-1 block text-muted-foreground">{description}</span>
      <span className="mt-2 block">
        <span className="font-medium text-foreground">Fórmula:</span> {formula}
      </span>
      <span className="mt-1 block">
        <span className="font-medium text-foreground">Fonte:</span> {dataSource}
      </span>
      <span className="mt-1 block text-muted-foreground">{emptyState}</span>
    </HoverTooltip>
  );
}
