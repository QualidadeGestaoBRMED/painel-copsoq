"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";

import { cn } from "@/src/lib/utils";

export type ChartConfig = Record<
  string,
  {
    label?: string;
    color?: string;
  }
>;

type ChartContextValue = {
  config: ChartConfig;
};

const ChartContext = React.createContext<ChartContextValue | null>(null);

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used within a <ChartContainer />");
  return context;
}

type ChartContainerProps = React.HTMLAttributes<HTMLDivElement> & {
  config: ChartConfig;
  children: React.ReactNode;
};

export function ChartContainer({ id, className, children, config, style, ...props }: ChartContainerProps) {
  const chartId = React.useId();
  const [mounted, setMounted] = React.useState(false);
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const updateSize = () => {
      setSize({ width: node.clientWidth, height: node.clientHeight });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const cssVars = React.useMemo(() => {
    return Object.entries(config).reduce<Record<string, string>>((acc, [key, item]) => {
      if (item.color) acc[`--color-${key}`] = item.color;
      return acc;
    }, {});
  }, [config]);

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        ref={containerRef}
        data-chart={id ?? chartId}
        className={cn(
          "[&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/60 [&_.recharts-text]:fill-muted-foreground [&_.recharts-tooltip-cursor]:stroke-border",
          className,
        )}
        style={{ ...(cssVars as React.CSSProperties), ...style }}
        {...props}
      >
        {mounted &&
        size.width > 0 &&
        size.height > 0 &&
        React.isValidElement(children)
          ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
              width: size.width,
              height: size.height,
            })
          : null}
      </div>
    </ChartContext.Provider>
  );
}

export const ChartTooltip = RechartsPrimitive.Tooltip;
export const ChartLegend = RechartsPrimitive.Legend;

type ChartTooltipContentProps = React.ComponentProps<"div"> &
  {
    active?: boolean;
    payload?: Array<{
      dataKey?: string | number;
      name?: string | number;
      value?: number | string;
      color?: string;
      payload?: { name?: string };
    }>;
    label?: string | number;
    hideLabel?: boolean;
    formatter?: (
      value: number,
      name: string,
      item: {
        dataKey?: string | number;
        name?: string | number;
        value?: number | string;
        color?: string;
        payload?: Record<string, number | string | undefined> & { name?: string };
      },
      index: number,
      payload: Array<{
        dataKey?: string | number;
        name?: string | number;
        value?: number | string;
        color?: string;
        payload?: Record<string, number | string | undefined> & { name?: string };
      }>,
    ) => React.ReactNode;
    labelFormatter?: (label: string) => React.ReactNode;
  };

export function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  hideLabel = false,
  formatter,
  labelFormatter,
}: ChartTooltipContentProps) {
  const { config } = useChart();

  if (!active || !payload?.length) return null;

  const safeLabel = label ? String(label) : "";
  const title = labelFormatter ? labelFormatter(safeLabel) : safeLabel;

  return (
    <div className={cn("rounded-md border border-border bg-background px-3 py-2 text-xs shadow-sm", className)}>
      {!hideLabel && title ? <p className="mb-1 text-muted-foreground">{title}</p> : null}
      <div className="space-y-1">
        {payload.map((item, index) => {
          const dataKey = String(item.name ?? item.dataKey ?? "value");
          const entry = config[dataKey];
          const rawValue = Number(item.value ?? 0);
          const formatted = formatter ? formatter(rawValue, dataKey, item, index, payload) : null;
          const isTuple = Array.isArray(formatted) && formatted.length === 2;
          const [valueNode, nameNode] = isTuple
            ? [formatted[0], formatted[1]]
            : [rawValue.toLocaleString("pt-BR"), entry?.label ?? item.name ?? dataKey];

          if (formatter && !isTuple && formatted) {
            return <React.Fragment key={`${dataKey}-${item.payload?.name ?? ""}`}>{formatted}</React.Fragment>;
          }

          return (
            <div key={`${dataKey}-${item.payload?.name ?? ""}`} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: item.color ?? entry?.color ?? "hsl(var(--primary))" }}
                />
                {nameNode}
              </span>
              <span className="font-medium text-foreground">{valueNode}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type ChartLegendContentProps = {
  className?: string;
  payload?: Array<{
    dataKey?: string | number;
    value?: string | number;
    color?: string;
  }>;
};

export function ChartLegendContent({ className, payload }: ChartLegendContentProps) {
  const { config } = useChart();
  if (!payload?.length) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-3 text-xs", className)}>
      {payload.map((item) => {
        const key = String(item.value ?? item.dataKey ?? "");
        const entry = config[key];
        return (
          <span key={key} className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: item.color ?? entry?.color ?? "hsl(var(--primary))" }}
            />
            {entry?.label ?? item.value ?? key}
          </span>
        );
      })}
    </div>
  );
}
