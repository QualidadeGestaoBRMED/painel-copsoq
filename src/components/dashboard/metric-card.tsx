import * as React from "react";

import { cn } from "@/src/lib/utils";

type MetricCardRootProps = React.HTMLAttributes<HTMLDivElement>;
type SlotProps = React.HTMLAttributes<HTMLParagraphElement>;

function Root({ className, ...props }: MetricCardRootProps) {
  return (
    <div
      className={cn("flex h-full flex-col rounded-lg border border-border bg-card p-6 shadow-sm", className)}
      {...props}
    />
  );
}

function Title({ className, ...props }: SlotProps) {
  return (
    <p
      className={cn("flex items-start gap-2 text-sm font-medium leading-snug text-muted-foreground", className)}
      {...props}
    />
  );
}

function Value({ className, ...props }: SlotProps) {
  return <p className={cn("mt-2 text-4xl font-bold leading-none tracking-tight text-foreground", className)} {...props} />;
}

function Meta({ className, ...props }: SlotProps) {
  return <p className={cn("mt-1 text-xs text-muted-foreground", className)} {...props} />;
}

export const MetricCard = Object.assign(Root, {
  Title,
  Value,
  Meta,
});

