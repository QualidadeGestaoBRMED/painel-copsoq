"use client";

import type { ReactNode } from "react";

import { cn } from "@/src/lib/utils";

type Side = "left" | "right" | "center";

type Props = {
  trigger: ReactNode;
  /** Lado de "ancoragem" da tooltip relativo ao trigger. */
  side?: Side;
  /** Largura fixa em pixels (padrão 288, equivalente a w-72). */
  width?: number;
  /** Conteúdo da tooltip — renderizado quando o trigger recebe hover/focus. */
  children: ReactNode;
  className?: string;
};

// Tooltip estática baseada apenas em hover/focus do grupo (sem JS).
// Centraliza o padrão `group hover/focus + opacity-0 group-hover:opacity-100`
// que vinha sendo replicado em diferentes componentes.
export function HoverTooltip({ trigger, children, side = "center", width = 288, className }: Props) {
  return (
    <span className="group relative inline-flex items-center">
      {trigger}
      <span
        role="tooltip"
        style={{ width }}
        className={cn(
          "pointer-events-none absolute top-full z-50 mt-2 rounded-md border border-border bg-popover p-3 text-left text-xs text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100",
          side === "left" && "right-0",
          side === "right" && "left-0",
          side === "center" && "left-1/2 -translate-x-1/2",
          className,
        )}
      >
        {children}
      </span>
    </span>
  );
}
