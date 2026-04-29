"use client";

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
import {
  normalizeDemandKey,
  type DashboardBigNumberViewModel,
} from "@/src/core/services/dashboard-big-number-view-model.service";
import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

type Props = {
  metrics: DashboardBigNumbers;
  viewModel: DashboardBigNumberViewModel;
};

export function DashboardMainKpis({ metrics, viewModel }: Props) {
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

  const quorumConfig = {
    qtd: {
      label: "Quantidade",
      color: "hsl(var(--accent))",
    },
  } satisfies ChartConfig;

  const pesquisasAtivasTipoConfig = {
    qtd: { label: "Quantidade", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  const demandPieConfig = {
    aep: { label: "AEP", color: "hsl(var(--primary))" },
    aet: { label: "AET", color: "hsl(var(--secondary))" },
    rdt: { label: "RDT", color: "hsl(var(--accent))" },
    mapeamento_psic_: { label: "Mapeamento Psic.", color: "hsl(var(--destructive))" },
    n_o_classificado: { label: "Não classificado", color: "hsl(var(--muted-foreground))" },
    value: { label: "Quantidade" },
  } satisfies ChartConfig;

  return (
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
          <MetricCard.Value>{viewModel.pesquisaUnavailable ? "-" : metrics.qtdPesquisasAtivas}</MetricCard.Value>
          {viewModel.pesquisaUnavailable ? (
            <MetricCard.Meta>{KPI_DEFINITIONS.pesquisasAtivas.emptyState}</MetricCard.Meta>
          ) : null}
          <ChartContainer config={pesquisasAtivasTipoConfig} className="mt-3 h-24 w-full">
            <BarChart accessibilityLayer data={viewModel.pesquisasAtivasTipoData} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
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
          <MetricCard.Value>{viewModel.pesquisaUnavailable ? "-" : metrics.qtdCopsoqEmAndamento}</MetricCard.Value>
          <ChartContainer config={pesquisasAtivasTipoConfig} className="mt-3 h-24 w-full">
            <BarChart accessibilityLayer data={viewModel.copsoqEmAndamentoTipoData} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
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
            {viewModel.quorumUnavailable ? (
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
          {viewModel.quorumUnavailable ? <MetricCard.Meta>{KPI_DEFINITIONS.quorumPesquisa.emptyState}</MetricCard.Meta> : null}
          <ChartContainer config={quorumConfig} className="mt-3 h-28 w-full">
            <BarChart accessibilityLayer data={viewModel.quorumData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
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
                          {viewModel.monthlyLabels[String(name)] ?? name}
                          <div className="ml-auto flex items-baseline gap-0.5 font-mono font-medium tabular-nums text-foreground">
                            {value.toLocaleString("pt-BR")}
                            <span className="font-normal text-muted-foreground">cards</span>
                          </div>
                          {index === 1 ? (
                            <div className="mt-1.5 flex basis-full items-center border-t pt-1.5 text-xs font-medium text-foreground">
                              Total
                              <div className="ml-auto flex items-baseline gap-0.5 font-mono font-medium tabular-nums text-foreground">
                                {(Number(item.payload?.iniciados ?? 0) + Number(item.payload?.completos ?? 0)).toLocaleString("pt-BR")}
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
              <BarChart accessibilityLayer data={viewModel.demandData} layout="vertical" margin={{ left: 28, right: 10 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
                <YAxis
                  type="category"
                  dataKey="key"
                  width={110}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => viewModel.demandLabels[normalizeDemandKey(String(value))] ?? String(value)}
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      hideLabel
                      formatter={(value, _name, item) => [
                        `${value.toLocaleString("pt-BR")} cards`,
                        viewModel.demandLabels[normalizeDemandKey(String(item.payload?.key ?? ""))] ??
                          String(item.payload?.key ?? ""),
                      ]}
                    />
                  }
                />
                <Bar dataKey="value" radius={6}>
                  {viewModel.demandData.map((entry) => (
                    <Cell key={entry.key} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
