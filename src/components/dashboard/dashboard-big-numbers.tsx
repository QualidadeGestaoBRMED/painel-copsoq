"use client";

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";

import { KpiInfoTooltip } from "@/src/components/dashboard/kpi-info-tooltip";
import { MetricCard } from "@/src/components/dashboard/metric-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/src/components/ui/chart";
import { KPI_DEFINITIONS } from "@/src/core/constants/kpi-definitions";
import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

type Props = {
  metrics: DashboardBigNumbers;
  loading?: boolean;
};

function ChartSkeleton({ className }: { className: string }) {
  return (
    <div className={className}>
      <div className="h-full w-full animate-pulse rounded-md bg-muted [animation-duration:1.8s] [animation-timing-function:ease-in-out]" />
    </div>
  );
}

export function DashboardBigNumbers({ metrics, loading = false }: Props) {
  const normalizeDemandKey = (value: string) => value.toLowerCase().replace(/\W+/g, "_");
  const pesquisaUnavailable = metrics.pesquisaSourceStatus !== "ready";
  const quorumUnavailable = metrics.pesquisaSourceStatus !== "ready";

  const monthlyConfig = {
    iniciados: {
      label: "Iniciados",
      color: "hsl(var(--secondary))",
    },
    completos: {
      label: "Completos",
      color: "hsl(var(--primary))",
    },
  } satisfies ChartConfig;
  const monthlyLabels: Record<string, string> = {
    iniciados: monthlyConfig.iniciados.label ?? "Iniciados",
    completos: monthlyConfig.completos.label ?? "Completos",
  };

  const quorumData = [
    { name: "Atingido", qtd: metrics.quorumAtingido ?? 0 },
    { name: "Pendente", qtd: Math.max((metrics.quorumTotal ?? 0) - (metrics.quorumAtingido ?? 0), 0) },
  ];

  const quorumConfig = {
    qtd: {
      label: "Quantidade",
      color: "hsl(var(--accent))",
    },
  } satisfies ChartConfig;

  const pesquisasAtivasTipoData = [
    { tipo: "AEP", qtd: metrics.pesquisasAtivasPorTipo.AEP },
    { tipo: "AET", qtd: metrics.pesquisasAtivasPorTipo.AET },
    { tipo: "PSICOSSOCIAL", qtd: metrics.pesquisasAtivasPorTipo.PSICOSSOCIAL },
  ];
  const pesquisasAtivasTipoConfig = {
    qtd: { label: "Quantidade", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  const demandPieData = Object.entries(metrics.volumeTipoDemanda).map(([key, value]) => ({
    key,
    keyId: normalizeDemandKey(key),
    value,
    fill: `var(--color-${normalizeDemandKey(key)})`,
  }));

  const demandPieConfig = {
    aep: { label: "AEP", color: "hsl(var(--primary))" },
    aet: { label: "AET", color: "hsl(var(--secondary))" },
    rdt: { label: "RDT", color: "hsl(var(--accent))" },
    mapeamento_psic_: { label: "Mapeamento Psic.", color: "hsl(var(--destructive))" },
    outros: { label: "Outros", color: "hsl(var(--muted-foreground))" },
    value: { label: "Quantidade" },
  } satisfies ChartConfig;
  const demandLabels: Record<string, string> = {
    aep: "AEP",
    aet: "AET",
    rdt: "RDT",
    mapeamento_psic_: "Mapeamento Psic.",
    outros: "Outros",
  };

  if (loading) {
    return (
      <section className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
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

  return (
    <section className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.pesquisasAtivas.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.pesquisasAtivas.title}
              description={KPI_DEFINITIONS.pesquisasAtivas.definition}
              formula={KPI_DEFINITIONS.pesquisasAtivas.formula}
              dataSource={KPI_DEFINITIONS.pesquisasAtivas.dataSource}
              emptyState={KPI_DEFINITIONS.pesquisasAtivas.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>{pesquisaUnavailable ? "-" : metrics.qtdPesquisasAtivas}</MetricCard.Value>
          {pesquisaUnavailable ? (
            <MetricCard.Meta>{KPI_DEFINITIONS.pesquisasAtivas.emptyState}</MetricCard.Meta>
          ) : null}
          {loading ? (
            <ChartSkeleton className="mt-3 h-24 w-full" />
          ) : (
            <ChartContainer config={pesquisasAtivasTipoConfig} className="mt-3 h-24 w-full">
              <BarChart
                accessibilityLayer
                data={pesquisasAtivasTipoData}
                margin={{ top: 6, right: 4, left: 4, bottom: 0 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis dataKey="tipo" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={26} />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      labelFormatter={() => "COPSOQ ativo"}
                      formatter={(value, _name, item) => [
                        `${value.toLocaleString("pt-BR")} cards`,
                        String(item.payload?.tipo ?? "Tipo"),
                      ]}
                    />
                  }
                />
                <Bar dataKey="qtd" fill="var(--color-qtd)" radius={6} />
              </BarChart>
            </ChartContainer>
          )}
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.cardsAguardandoVisita.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.cardsAguardandoVisita.title}
              description={KPI_DEFINITIONS.cardsAguardandoVisita.definition}
              formula={KPI_DEFINITIONS.cardsAguardandoVisita.formula}
              dataSource={KPI_DEFINITIONS.cardsAguardandoVisita.dataSource}
              emptyState={KPI_DEFINITIONS.cardsAguardandoVisita.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>{metrics.qtdAguardandoVisita}</MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.tmElaboracaoLaudo.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.tmElaboracaoLaudo.title}
              description={KPI_DEFINITIONS.tmElaboracaoLaudo.definition}
              formula={KPI_DEFINITIONS.tmElaboracaoLaudo.formula}
              dataSource={KPI_DEFINITIONS.tmElaboracaoLaudo.dataSource}
              emptyState={KPI_DEFINITIONS.tmElaboracaoLaudo.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>
            {metrics.tmElaboracaoLaudo ?? "-"}
            {metrics.tmElaboracaoLaudo !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.tmElaboracaoAetAep.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.tmElaboracaoAetAep.title}
              description={KPI_DEFINITIONS.tmElaboracaoAetAep.definition}
              formula={KPI_DEFINITIONS.tmElaboracaoAetAep.formula}
              dataSource={KPI_DEFINITIONS.tmElaboracaoAetAep.dataSource}
              emptyState={KPI_DEFINITIONS.tmElaboracaoAetAep.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>
            {metrics.tmElaboracaoAetAep ?? "-"}
            {metrics.tmElaboracaoAetAep !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.tmRelatorioVisita.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.tmRelatorioVisita.title}
              description={KPI_DEFINITIONS.tmRelatorioVisita.definition}
              formula={KPI_DEFINITIONS.tmRelatorioVisita.formula}
              dataSource={KPI_DEFINITIONS.tmRelatorioVisita.dataSource}
              emptyState={KPI_DEFINITIONS.tmRelatorioVisita.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>
            {metrics.tmElaboracaoRelatorioVisita ?? "-"}
            {metrics.tmElaboracaoRelatorioVisita !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.cicloVidaAep.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.cicloVidaAep.title}
              description={KPI_DEFINITIONS.cicloVidaAep.definition}
              formula={KPI_DEFINITIONS.cicloVidaAep.formula}
              dataSource={KPI_DEFINITIONS.cicloVidaAep.dataSource}
              emptyState={KPI_DEFINITIONS.cicloVidaAep.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>
            {metrics.cicloVidaAep ?? "-"}
            {metrics.cicloVidaAep !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.cicloVidaAet.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.cicloVidaAet.title}
              description={KPI_DEFINITIONS.cicloVidaAet.definition}
              formula={KPI_DEFINITIONS.cicloVidaAet.formula}
              dataSource={KPI_DEFINITIONS.cicloVidaAet.dataSource}
              emptyState={KPI_DEFINITIONS.cicloVidaAet.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>
            {metrics.cicloVidaAet ?? "-"}
            {metrics.cicloVidaAet !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            {KPI_DEFINITIONS.quorumPesquisa.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.quorumPesquisa.title}
              description={KPI_DEFINITIONS.quorumPesquisa.definition}
              formula={KPI_DEFINITIONS.quorumPesquisa.formula}
              dataSource={KPI_DEFINITIONS.quorumPesquisa.dataSource}
              emptyState={KPI_DEFINITIONS.quorumPesquisa.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>
            {quorumUnavailable ? (
              "-"
            ) : (
              <>
                {metrics.quorumPercent}%{" "}
                <span className="text-base text-muted-foreground">
                  ({metrics.quorumAtingido}/{metrics.quorumTotal})
                </span>
              </>
            )}
          </MetricCard.Value>
          {quorumUnavailable ? (
            <MetricCard.Meta>{KPI_DEFINITIONS.quorumPesquisa.emptyState}</MetricCard.Meta>
          ) : null}
          {loading ? (
            <ChartSkeleton className="mt-3 h-28 w-full" />
          ) : (
            <ChartContainer config={quorumConfig} className="mt-3 h-28 w-full">
              <BarChart accessibilityLayer data={quorumData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={30} />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      labelFormatter={() => "Quórum sobre total COPSOQ"}
                      formatter={(value, _name, item) => [
                        `${value.toLocaleString("pt-BR")} cards`,
                        String(item.payload?.name ?? "Quantidade"),
                      ]}
                    />
                  }
                />
                <Bar dataKey="qtd" fill="var(--color-qtd)" radius={6} />
              </BarChart>
            </ChartContainer>
          )}
        </MetricCard>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="inline-flex items-center gap-2">
              {KPI_DEFINITIONS.iniciadosCompletos.title}
              <KpiInfoTooltip
                title={KPI_DEFINITIONS.iniciadosCompletos.title}
                description={KPI_DEFINITIONS.iniciadosCompletos.definition}
                formula={KPI_DEFINITIONS.iniciadosCompletos.formula}
                dataSource={KPI_DEFINITIONS.iniciadosCompletos.dataSource}
                emptyState={KPI_DEFINITIONS.iniciadosCompletos.emptyState}
              />
            </CardTitle>
            <CardDescription>Últimos 6 meses</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <ChartSkeleton className="h-64 w-full" />
            ) : (
              <ChartContainer config={monthlyConfig} className="h-64 w-full">
                <BarChart accessibilityLayer data={metrics.fluxoMensal}>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    tickMargin={10}
                    axisLine={false}
                    tickFormatter={(value) => String(value).slice(0, 3)}
                  />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={30} />
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent
                        hideLabel
                        className="w-[190px]"
                        formatter={(value, name, item, index) => (
                          <>
                            <div
                              className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: `var(--color-${name})` }}
                            />
                            {monthlyLabels[name] ?? name}
                            <div className="ml-auto flex items-baseline gap-0.5 font-mono font-medium tabular-nums text-foreground">
                              {value.toLocaleString("pt-BR")}
                              <span className="font-normal text-muted-foreground">cards</span>
                            </div>
                            {index === 1 ? (
                              <div className="mt-1.5 flex basis-full items-center border-t pt-1.5 text-xs font-medium text-foreground">
                                Total
                                <div className="ml-auto flex items-baseline gap-0.5 font-mono font-medium tabular-nums text-foreground">
                                  {(
                                    Number(item.payload?.iniciados ?? 0) +
                                    Number(item.payload?.completos ?? 0)
                                  ).toLocaleString("pt-BR")}
                                  <span className="font-normal text-muted-foreground">cards</span>
                                </div>
                              </div>
                            ) : null}
                          </>
                        )}
                      />
                    }
                  />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="iniciados" stackId="a" fill="var(--color-iniciados)" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="completos" stackId="a" fill="var(--color-completos)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="items-center pb-0">
            <CardTitle className="inline-flex items-center gap-2">
              {KPI_DEFINITIONS.volumeTipoDemanda.title}
              <KpiInfoTooltip
                title={KPI_DEFINITIONS.volumeTipoDemanda.title}
                description={KPI_DEFINITIONS.volumeTipoDemanda.definition}
                formula={KPI_DEFINITIONS.volumeTipoDemanda.formula}
                dataSource={KPI_DEFINITIONS.volumeTipoDemanda.dataSource}
                emptyState={KPI_DEFINITIONS.volumeTipoDemanda.emptyState}
              />
            </CardTitle>
            <CardDescription>AEP, AET, RDT, Mapeamento e Outros</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 pb-0">
            {loading ? (
              <ChartSkeleton className="mx-auto aspect-square max-h-[300px] w-full pb-0" />
            ) : (
              <ChartContainer
                config={demandPieConfig}
                className="mx-auto aspect-square max-h-[300px] pb-0 [&_.recharts-pie-label-text]:fill-foreground"
              >
                <PieChart>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        hideLabel
                        formatter={(value, name) => {
                          const key = normalizeDemandKey(name);
                          return [`${value.toLocaleString("pt-BR")} cards`, demandLabels[key] ?? name];
                        }}
                      />
                    }
                  />
                  <Pie data={demandPieData} dataKey="value" nameKey="key" label>
                    {demandPieData.map((entry) => (
                      <Cell key={entry.key} fill={entry.fill} />
                    ))}
                  </Pie>
                  <ChartLegend content={<ChartLegendContent />} />
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
