import * as React from "react";

import { cn } from "@/src/lib/utils";

type ProgressProps = React.HTMLAttributes<HTMLDivElement> & {
  value?: number | null;
  indicatorClassName?: string;
};

export function Progress({ value = 0, className, indicatorClassName, ...props }: ProgressProps) {
  const safeValue = Math.min(100, Math.max(0, Number(value ?? 0)));

  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-muted", className)} {...props}>
      <div
        className={cn("h-full rounded-full bg-primary transition-all", indicatorClassName)}
        style={{ width: `${safeValue}%` }}
      />
    </div>
  );
}
