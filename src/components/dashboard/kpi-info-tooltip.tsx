"use client";

import { cn } from "@/src/lib/utils";

type Props = {
  title: string;
  description: string;
  formula: string;
  dataSource: string;
  emptyState: string;
  className?: string;
};

export function KpiInfoTooltip({ title, description, formula, dataSource, emptyState, className }: Props) {
  return (
    <span className={cn("group relative inline-flex items-center", className)}>
      <button
        type="button"
        aria-label={`Detalhes do indicador ${title}`}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border/80 bg-background/70 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        i
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-72 -translate-x-1/2 rounded-md border border-border bg-popover p-3 text-left text-xs text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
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
      </span>
    </span>
  );
}

