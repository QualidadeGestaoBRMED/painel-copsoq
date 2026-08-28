"use client";

import { memo, useEffect, useMemo, useState } from "react";

import { DashboardCompanyKpis } from "@/src/components/dashboard/dashboard-company-kpis";
import { DashboardMainKpis } from "@/src/components/dashboard/dashboard-main-kpis";
import { MetricCard } from "@/src/components/dashboard/metric-card";
import { Card, CardContent, CardHeader } from "@/src/components/ui/card";
import { cn } from "@/src/lib/utils";
import { buildDashboardBigNumberViewModel } from "@/src/core/services/dashboard-big-number-view-model.service";
import type { DashboardBigNumbers as DashboardBigNumbersMetrics } from "@/src/core/services/dashboard-metrics.service";

type Props = {
  metrics: DashboardBigNumbersMetrics;
  loading?: boolean;
  page: DashboardKpiPage;
  onPageChange: (page: DashboardKpiPage) => void;
};

export type DashboardKpiPage = "empresa" | "original";

const shimmer = "animate-pulse rounded bg-muted [animation-duration:1.8s] [animation-timing-function:ease-in-out]";

function Block({ className }: { className: string }) {
  return <div className={cn(shimmer, className)} />;
}

function ChartSkeleton({ className }: { className: string }) {
  return (
    <div className={className}>
      <div className={cn(shimmer, "h-full w-full rounded-md")} />
    </div>
  );
}

function CardHeaderSkeleton() {
  return (
    <CardHeader>
      <Block className="h-5 w-1/2" />
      <Block className="h-4 w-1/3" />
    </CardHeader>
  );
}

// Skeleton do MetricCard. `chart` reserva a mesma altura do gráfico embutido nos
// cards da folha "original"; na folha "empresa" os cards são só título + valor.
function MetricCardSkeleton({ chart = false }: { chart?: boolean }) {
  return (
    <MetricCard>
      <Block className="h-4 w-3/4" />
      <Block className="mt-2 h-9 w-24" />
      {chart ? <ChartSkeleton className="mt-4 h-28 w-full" /> : null}
    </MetricCard>
  );
}

// Espelha DashboardMainKpis: 4 cards (3 com gráfico), 2 cards de 300px e o
// cabeçalho do accordion de composição.
function OriginalSheetSkeleton() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCardSkeleton chart />
        <MetricCardSkeleton />
        <MetricCardSkeleton chart />
        <MetricCardSkeleton chart />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <Card key={`chart-skeleton-${index}`}>
            <CardHeader className="pb-4">
              <Block className="h-6 w-1/2" />
              <Block className="h-4 w-1/3" />
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <ChartSkeleton className="h-[300px] w-full" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeaderSkeleton />
      </Card>
    </>
  );
}

// Espelha DashboardCompanyKpis: 5 cards simples, 2 listas de distribuição e a
// tabela operacional de 440px com a linha de paginação.
function CompanySheetSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <MetricCardSkeleton key={`company-metric-skeleton-${index}`} />
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <Card key={`distribution-skeleton-${index}`}>
            <CardHeaderSkeleton />
            <CardContent>
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((__, item) => (
                  <div key={`distribution-item-${index}-${item}`} className="space-y-1">
                    <Block className="h-5 w-full" />
                    <div className="h-2 rounded-full bg-muted" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeaderSkeleton />
        <CardContent className="pt-6">
          <ChartSkeleton className="h-[440px] w-full" />
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <Block className="h-5 w-40" />
            <Block className="h-9 w-64" />
          </div>
        </CardContent>
      </Card>
    </div>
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

  // A navegação entre folhas e o skeleton ficam dentro da MESMA <section>, com a
  // mesma estrutura do conteúdo final. Antes o estado de loading devolvia outra
  // árvore: a barra de folhas só nascia depois do load (empurrando os KPIs ~41px
  // para baixo) e o skeleton tinha 6 cards em 3 colunas onde o real tem 4 em 4 ou
  // 5 em 5. Cada troca dessas era layout shift.
  return (
    <section className="space-y-3">
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => onPageChange("empresa")}
          disabled={loading || page === "empresa"}
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Ir para folha anterior"
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => onPageChange("original")}
          disabled={loading || page === "original"}
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Ir para próxima folha"
        >
          →
        </button>
      </div>

      {loading ? (
        page === "original" ? (
          <OriginalSheetSkeleton />
        ) : (
          <CompanySheetSkeleton />
        )
      ) : page === "original" ? (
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
