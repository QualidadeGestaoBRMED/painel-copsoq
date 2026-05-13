import type { ReactNode } from "react";

import { cn } from "@/src/lib/utils";

export type StatusBadgeTone = "success" | "warning" | "destructive" | "muted" | "info" | "concluido";

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  success: "bg-primary/10 text-primary",
  warning: "bg-secondary/20 text-foreground",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
  info: "bg-accent/20 text-foreground",
  concluido: "border border-sky-200 bg-sky-50 text-sky-700",
};

type Props = {
  tone: StatusBadgeTone;
  children: ReactNode;
  title?: string;
  className?: string;
};

// Pill colorida usada em coluna Status, Quórum, Em dia/Atraso etc.
// Centraliza o estilo `inline-flex rounded-md px-2 py-1 text-xs` que estava replicado.
export function StatusBadge({ tone, children, title, className }: Props) {
  return (
    <span
      title={title}
      className={cn("inline-flex rounded-md px-2 py-1 text-xs", TONE_CLASSES[tone], className)}
    >
      {children}
    </span>
  );
}
