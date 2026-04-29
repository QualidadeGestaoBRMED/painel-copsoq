"use client";

import { useEffect, useMemo, useState } from "react";

import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";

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
import { cn } from "@/src/lib/utils";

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

function DistributionList({ items }: { items: Array<[string, number]> }) {
  const total = items.reduce((acc, [, value]) => acc + value, 0);
  const top = items.slice(0, 5);

  return (
    <div className="space-y-2">
      {top.length === 0 ? <p className="text-sm text-muted-foreground">Sem dados.</p> : null}
      {top.map(([label, value]) => {
        const percent = total > 0 ? Math.round((value / total) * 100) : 0;
        return (
          <div key={label} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="truncate text-foreground">{label}</span>
              <span className="text-muted-foreground">{value}</span>
            </div>
            <div className="h-2 rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Sheet2Info({
  title,
  description,
  formula,
}: {
  title: string;
  description: string;
  formula: string;
}) {
  return (
    <KpiInfoTooltip
      title={title}
      description={description}
      formula={formula}
      dataSource="Cards filtrados do Roadmap NR-01 no Pipefy"
      emptyState="Quando não houver dados suficientes, o valor pode aparecer zerado ou vazio."
    />
  );
}

export function DashboardBigNumbers({ metrics, loading = false }: Props) {
  const [page, setPage] = useState<"original" | "empresa">("original");
  const [sheet2Animating, setSheet2Animating] = useState(false);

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
  const copsoqEmAndamentoTipoData = [
    { tipo: "AEP", qtd: metrics.copsoqEmAndamentoPorTipo.AEP },
    { tipo: "AET", qtd: metrics.copsoqEmAndamentoPorTipo.AET },
    { tipo: "PSICOSSOCIAL", qtd: metrics.copsoqEmAndamentoPorTipo.PSICOSSOCIAL },
  ];
  const pesquisasAtivasTipoConfig = {
    qtd: { label: "Quantidade", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  const demandValues = {
    ...metrics.volumeTipoDemanda,
    "NÃO CLASSIFICADO": (metrics.volumeTipoDemanda.OUTROS ?? 0) + (metrics.volumeTipoDemanda.PGR ?? 0),
  };
  const demandData = Object.entries(demandValues)
    .filter(([key]) => key !== "OUTROS" && key !== "PGR")
    .map(([key, value]) => ({
      key,
      keyId: normalizeDemandKey(key),
      value,
      fill: `var(--color-${normalizeDemandKey(key)})`,
    }))
    .sort((a, b) => b.value - a.value);

  const demandPieConfig = {
    aep: { label: "AEP", color: "hsl(var(--primary))" },
    aet: { label: "AET", color: "hsl(var(--secondary))" },
    rdt: { label: "RDT", color: "hsl(var(--accent))" },
    mapeamento_psic_: { label: "Mapeamento Psic.", color: "hsl(var(--destructive))" },
    n_o_classificado: { label: "Não classificado", color: "hsl(var(--muted-foreground))" },
    value: { label: "Quantidade" },
  } satisfies ChartConfig;
  const demandLabels: Record<string, string> = {
    aep: "AEP",
    aet: "AET",
    rdt: "RDT",
    mapeamento_psic_: "Mapeamento Psic.",
    n_o_classificado: "Não classificado",
  };
  if (loading) {
    return <OriginalSkeleton />;
  }

  return (
    <section className="space-y-3">
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setPage("original")}
          disabled={page === "original"}
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Ir para folha anterior"
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => setPage("empresa")}
          disabled={page === "empresa"}
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Ir para próxima folha"
        >
          →
        </button>
      </div>

      {page === "original" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
                {KPI_DEFINITIONS.copsoqEmAndamento.title}
                <KpiInfoTooltip
                  title={KPI_DEFINITIONS.copsoqEmAndamento.title}
                  description={KPI_DEFINITIONS.copsoqEmAndamento.definition}
                  formula={KPI_DEFINITIONS.copsoqEmAndamento.formula}
                  dataSource={KPI_DEFINITIONS.copsoqEmAndamento.dataSource}
                  emptyState={KPI_DEFINITIONS.copsoqEmAndamento.emptyState}
                />
              </MetricCard.Title>
              <MetricCard.Value>{pesquisaUnavailable ? "-" : metrics.qtdCopsoqEmAndamento}</MetricCard.Value>
              <ChartContainer config={pesquisasAtivasTipoConfig} className="mt-3 h-24 w-full">
                <BarChart accessibilityLayer data={copsoqEmAndamentoTipoData} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="tipo" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={26} />
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent
                        labelFormatter={() => "COPSOQ em andamento"}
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
                {metrics.tmElaboracaoLaudo !== null ? " dias úteis" : ""}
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
                {metrics.tmElaboracaoRelatorioVisita !== null ? " dias úteis" : ""}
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
              {quorumUnavailable ? <MetricCard.Meta>{KPI_DEFINITIONS.quorumPesquisa.emptyState}</MetricCard.Meta> : null}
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
                <CardDescription>Demandas por jornada unificada</CardDescription>
              </CardHeader>
              <CardContent className="flex-1 space-y-3 pb-0">
                <ChartContainer config={demandPieConfig} className="h-[300px] w-full">
                  <BarChart accessibilityLayer data={demandData} layout="vertical" margin={{ left: 28, right: 10 }}>
                    <CartesianGrid horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
                    <YAxis
                      type="category"
                      dataKey="key"
                      width={110}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => demandLabels[normalizeDemandKey(String(value))] ?? String(value)}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={
                        <ChartTooltipContent
                          hideLabel
                          formatter={(value, _name, item) => [
                            `${value.toLocaleString("pt-BR")} cards`,
                            demandLabels[normalizeDemandKey(String(item.payload?.key ?? ""))] ?? String(item.payload?.key ?? ""),
                          ]}
                        />
                      }
                    />
                    <Bar dataKey="value" radius={6}>
                      {demandData.map((entry) => (
                        <Cell key={entry.key} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>
        </>
      ) : (
        <div
          className={cn(
            "space-y-4 transition-all duration-200 ease-out",
            sheet2Animating ? "translate-y-1 opacity-70" : "translate-y-0 opacity-100",
          )}
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard>
              <MetricCard.Title className="inline-flex items-center gap-2">
                Visita agendada
                <Sheet2Info
                  title="Visita agendada"
                  description="Quantidade de empresas com visita planejada ou visita obrigatória ainda não realizada."
                  formula="diaVisitaPlanejada preenchido OU (visitaObrigatoria=true E visitaRealizada=false)"
                />
              </MetricCard.Title>
              <MetricCard.Value>{metrics.companyTotals.visitaAgendada}</MetricCard.Value>
            </MetricCard>
            <MetricCard>
              <MetricCard.Title className="inline-flex items-center gap-2">
                Visita realizada
                <Sheet2Info
                  title="Visita realizada"
                  description="Quantidade de empresas com visita técnica realizada ou confirmada por relatório anexado."
                  formula="visitaTecnica preenchida OU anexar_relat_rio_elaborado preenchido"
                />
              </MetricCard.Title>
              <MetricCard.Value>{metrics.companyTotals.visitaRealizada}</MetricCard.Value>
            </MetricCard>
            <MetricCard>
              <MetricCard.Title className="inline-flex items-center gap-2">
                Laudo emitido
                <Sheet2Info
                  title="Laudo emitido"
                  description="Quantidade de empresas com relatório/laudo anexado no card."
                  formula="Campos de laudo/anexo preenchidos: relatório elaborado, laudos COPSOQ ou anexar laudo"
                />
              </MetricCard.Title>
              <MetricCard.Value>{metrics.companyTotals.laudoEmitido}</MetricCard.Value>
            </MetricCard>
            <MetricCard>
              <MetricCard.Title className="inline-flex items-center gap-2">
                Em dia
                <Sheet2Info
                  title="Em dia"
                  description="Empresas sem sinal de atraso por prazo AEP, sem situação operacional travada e dentro do SLA atual."
                  formula="NOT aepAtrasado E situacao != 'TRAVADO' E slaAtualDias <= slaAtualLimiteDias"
                />
              </MetricCard.Title>
              <MetricCard.Value>{metrics.companyTotals.emDia}</MetricCard.Value>
            </MetricCard>
            <MetricCard>
              <MetricCard.Title className="inline-flex items-center gap-2">
                Atraso
                <Sheet2Info
                  title="Atraso"
                  description="Empresas com prazo vencido no AEP, situação operacional travada ou SLA atual excedido."
                  formula="aepAtrasado OU situacao == 'TRAVADO' OU slaAtualDias > slaAtualLimiteDias"
                />
              </MetricCard.Title>
              <MetricCard.Value>{metrics.companyTotals.atraso}</MetricCard.Value>
            </MetricCard>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  Tier
                  <Sheet2Info
                    title="Distribuição por Tier"
                    description="Ranking de empresas por tier no recorte atual."
                    formula="Contagem de empresas por valor do campo Tier"
                  />
                </CardTitle>
                <CardDescription>Top 5</CardDescription>
              </CardHeader>
              <CardContent>
                <DistributionList items={metrics.tierDistribution} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="inline-flex items-center gap-2">
                  Squad
                  <Sheet2Info
                    title="Distribuição por Squad"
                    description="Ranking de empresas por squad no recorte atual."
                    formula="Contagem de empresas por valor do campo Squad"
                  />
                </CardTitle>
                <CardDescription>Top 5</CardDescription>
              </CardHeader>
              <CardContent>
                <DistributionList items={metrics.squadDistribution} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="pt-6">
              <div className="max-h-[440px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="px-2 py-2">Empresa</th>
                      <th className="px-2 py-2">Grupo</th>
                      <th className="px-2 py-2">Fase</th>
                      <th className="px-2 py-2">Tempo na fase</th>
                      <th className="px-2 py-2">Visita agendada</th>
                      <th className="px-2 py-2">Visita realizada</th>
                      <th className="px-2 py-2">Laudo emitido</th>
                      <th className="px-2 py-2">Prazo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.companyKpis.map((item) => (
                      <tr key={item.id} className="border-b">
                        <td className="px-2 py-2 font-medium text-foreground">{item.empresa}</td>
                        <td className="px-2 py-2">{item.grupoEmpresa ?? "-"}</td>
                        <td className="px-2 py-2">{item.faseProjeto}</td>
                        <td className="px-2 py-2">
                          {item.tempoNaFaseDias ?? "-"}
                          {item.tempoNaFaseDias !== null ? " dias úteis" : ""}
                        </td>
                        <td className="px-2 py-2">{item.visitaAgendada ? "Sim" : "Não"}</td>
                        <td className="px-2 py-2">{item.visitaRealizada ? "Sim" : "Não"}</td>
                        <td className="px-2 py-2">{item.laudoEmitido ? "Sim" : "Não"}</td>
                        <td className="px-2 py-2">
                          <span
                            className={cn(
                              "inline-flex rounded px-2 py-0.5 text-xs",
                              item.statusPrazo === "Em dia"
                                ? "bg-primary/15 text-primary"
                                : "bg-destructive/15 text-destructive",
                            )}
                          >
                            {item.statusPrazo}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
