"use client";

import { memo, useEffect, useMemo, useState } from "react";

import { DashboardCompanyKpis } from "@/src/components/dashboard/dashboard-company-kpis";
import { DashboardMainKpis } from "@/src/components/dashboard/dashboard-main-kpis";
import { MetricCard } from "@/src/components/dashboard/metric-card";
import { Card, CardContent, CardHeader } from "@/src/components/ui/card";
import { buildDashboardBigNumberViewModel } from "@/src/core/services/dashboard-big-number-view-model.service";
import type { DashboardBigNumbers as DashboardBigNumbersMetrics } from "@/src/core/services/dashboard-metrics.service";

type Props = {
  metrics: DashboardBigNumbersMetrics;
  loading?: boolean;
  page: DashboardKpiPage;
  onPageChange: (page: DashboardKpiPage) => void;
};

export type DashboardKpiPage = "empresa" | "original";

function ChartSkeleton({ className }: { className: string }) {
  return (
    <div className={className}>
      <div className="h-full w-full animate-pulse rounded-md bg-muted [animation-duration:1.8s] [animation-timing-function:ease-in-out]" />
    </div>
  );
}

function OriginalSkeleton() {
  return (
    <section className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <MetricCard key={`metric-skeleton-${index}`}>
            <div className="space-y-3">
              <div className="h-4 w-3/4 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
              <div className="h-8 w-24 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
              <ChartSkeleton className="h-20 w-full" />
            </div>
          </MetricCard>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="h-5 w-1/2 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
          </CardHeader>
          <CardContent>
            <ChartSkeleton className="h-64 w-full" />
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="items-center pb-0">
            <div className="h-5 w-1/2 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted [animation-duration:1.8s]" />
          </CardHeader>
          <CardContent className="flex-1 pb-0">
            <ChartSkeleton className="mx-auto aspect-square max-h-[300px] w-full pb-0" />
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function DashboardBigNumbersComponent({ metrics, loading = false, page, onPageChange }: Props) {
  const [sheet2Animating, setSheet2Animating] = useState(false);
  const viewModel = useMemo(() => buildDashboardBigNumberViewModel(metrics), [metrics]);

  const sheet2Signature = useMemo(
    () =>
      JSON.stringify({
        totals: metrics.companyTotals,
        tier: metrics.tierDistribution.slice(0, 5),
        squad: metrics.squadDistribution.slice(0, 5),
        rows: metrics.companyKpis.length,
      }),
    [metrics.companyTotals, metrics.tierDistribution, metrics.squadDistribution, metrics.companyKpis.length],
  );

  useEffect(() => {
    if (page !== "empresa") return;
    setSheet2Animating(true);
    const timer = window.setTimeout(() => setSheet2Animating(false), 220);
    return () => window.clearTimeout(timer);
  }, [page, sheet2Signature]);

  if (loading) {
    return <OriginalSkeleton />;
  }

  return (
    <section className="space-y-3">
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => onPageChange("empresa")}
          disabled={page === "empresa"}
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Ir para folha anterior"
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => onPageChange("original")}
          disabled={page === "original"}
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Ir para próxima folha"
        >
          →
        </button>
      </div>

      {page === "original" ? (
        <DashboardMainKpis metrics={metrics} viewModel={viewModel} />
      ) : (
        <DashboardCompanyKpis metrics={metrics} animating={sheet2Animating} />
      )}
    </section>
  );
}

// Memoizado pelo mesmo motivo da tabela: a folha "empresa" renderiza uma tabela de
// centenas de linhas e dois gráficos, e nada disso muda no commit da tecla.
export const DashboardBigNumbers = memo(DashboardBigNumbersComponent);
