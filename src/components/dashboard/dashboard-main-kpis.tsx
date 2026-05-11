"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/src/components/ui/accordion";
import { Badge } from "@/src/components/ui/badge";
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
import type { FlowDemandType } from "@/src/types/dashboard";

type Props = {
  metrics: DashboardBigNumbers;
  viewModel: DashboardBigNumberViewModel;
};

type FlowStatusFilter = "Todos" | "Iniciado" | "Completo";
type DemandFilter = "Todos" | FlowDemandType;
type MonthFilter = "Todos" | string;

function formatEventDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date(value));
}

export function DashboardMainKpis({ metrics, viewModel }: Props) {
  const [flowMonthFilter, setFlowMonthFilter] = useState<MonthFilter>("Todos");
  const [flowStatusFilter, setFlowStatusFilter] = useState<FlowStatusFilter>("Todos");
  const [flowDemandFilter, setFlowDemandFilter] = useState<DemandFilter>("Todos");
  const [flowGroupFilter, setFlowGroupFilter] = useState("Todos");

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
    pgr: { label: "PGR", color: "hsl(var(--foreground))" },
    outros: { label: "Aguardando definição", color: "hsl(var(--muted-foreground))" },
    value: { label: "Quantidade" },
  } satisfies ChartConfig;

  const demandData = useMemo(() => {
    const counts = new Map<FlowDemandType, number>();

    metrics.fluxoComposicao
      .filter((item) => item.status === "Iniciado")
      .filter((item) => flowMonthFilter === "Todos" || item.monthKey === flowMonthFilter)
      .forEach((item) => {
        item.servicos.forEach((service) => {
          counts.set(service, (counts.get(service) ?? 0) + 1);
        });
      });

    return Array.from(counts.entries())
      .map(([key, value]) => ({
        key,
        keyId: normalizeDemandKey(key),
        value,
        fill: `var(--color-${normalizeDemandKey(key)})`,
      }))
      .sort((a, b) => b.value - a.value);
  }, [flowMonthFilter, metrics.fluxoComposicao]);

  const demandFilters = demandData.filter((item) => item.value > 0).map((item) => item.key as FlowDemandType);

  const monthOptions = metrics.fluxoMensal.map((item) => ({
    key: item.monthKey,
    label: item.month,
  }));

  const selectedMonthLabel =
    flowMonthFilter === "Todos" ? "últimos 6 meses" : monthOptions.find((item) => item.key === flowMonthFilter)?.label ?? flowMonthFilter;

  const groupOptions = useMemo(() => {
    const groups = metrics.fluxoComposicao
      .filter((item) => flowMonthFilter === "Todos" || item.monthKey === flowMonthFilter)
      .filter((item) => flowStatusFilter === "Todos" || item.status === flowStatusFilter)
      .filter((item) => flowDemandFilter === "Todos" || item.servicos.includes(flowDemandFilter))
      .map((item) => item.grupoEmpresa ?? "-")
      .filter((value) => value.trim().length > 0);

    return Array.from(new Set(groups)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [flowDemandFilter, flowMonthFilter, flowStatusFilter, metrics.fluxoComposicao]);

  const flowComposition = useMemo(() => {
    return metrics.fluxoComposicao.filter((item) => {
      const monthMatches = flowMonthFilter === "Todos" || item.monthKey === flowMonthFilter;
      const statusMatches = flowStatusFilter === "Todos" || item.status === flowStatusFilter;
      const demandMatches = flowDemandFilter === "Todos" || item.servicos.includes(flowDemandFilter);
      const groupMatches = flowGroupFilter === "Todos" || (item.grupoEmpresa ?? "-") === flowGroupFilter;
      return monthMatches && statusMatches && demandMatches && groupMatches;
    });
  }, [flowDemandFilter, flowGroupFilter, flowMonthFilter, flowStatusFilter, metrics.fluxoComposicao]);

  const flowCompositionPreview = flowComposition.slice(0, 12);

  useEffect(() => {
    if (flowDemandFilter !== "Todos" && !demandFilters.includes(flowDemandFilter)) {
      setFlowDemandFilter("Todos");
    }
  }, [demandFilters, flowDemandFilter]);

  useEffect(() => {
    if (flowGroupFilter !== "Todos" && !groupOptions.includes(flowGroupFilter)) {
      setFlowGroupFilter("Todos");
    }
  }, [flowGroupFilter, groupOptions]);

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
            {KPI_DEFINITIONS.laudosEmElaboracao.title}
            <KpiInfoTooltip
              title={KPI_DEFINITIONS.laudosEmElaboracao.title}
              description={KPI_DEFINITIONS.laudosEmElaboracao.definition}
              formula={KPI_DEFINITIONS.laudosEmElaboracao.formula}
              dataSource={KPI_DEFINITIONS.laudosEmElaboracao.dataSource}
              emptyState={KPI_DEFINITIONS.laudosEmElaboracao.emptyState}
            />
          </MetricCard.Title>
          <MetricCard.Value>{viewModel.pesquisaUnavailable ? "-" : metrics.qtdLaudosEmElaboracao}</MetricCard.Value>
          <ChartContainer config={pesquisasAtivasTipoConfig} className="mt-3 h-24 w-full">
            <BarChart accessibilityLayer data={viewModel.laudosEmElaboracaoTipoData} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="tipo" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={26} />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    labelFormatter={() => "Laudos de FRPS em elaboração"}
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
          <CardHeader className="gap-3 pb-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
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
                <CardDescription>Serviços dos {selectedMonthLabel}</CardDescription>
              </div>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                Mês
                <select
                  className="block h-9 min-w-32 rounded-md border border-input bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  value={flowMonthFilter}
                  onChange={(event) => setFlowMonthFilter(event.target.value)}
                >
                  <option value="Todos">Todos</option>
                  {monthOptions.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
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
                  {demandData.map((entry) => (
                    <Cell key={entry.key} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Accordion>
        <AccordionItem value="flow-composition">
          <Card>
            <CardHeader>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <AccordionTrigger className="w-auto justify-start gap-2">
                    <span className="text-lg font-semibold leading-none tracking-tight">
                      Composição dos últimos 6 meses
                    </span>
                  </AccordionTrigger>
                  <KpiInfoTooltip
                    title="Composição dos últimos 6 meses"
                    description="Lista os cards avô que entram nos gráficos de iniciados/completos e no volume por tipo de demanda."
                    formula="Uma linha por card avô e evento. Iniciado usa a primeira data entre dataInicioFluxo/dataSolicitacao. Completo usa dataFinalizacaoCliente. Serviço vem do tipoDemanda da jornada; se não houver, usa serviceDemandTypes do card avô. Mapeamento Psic. só entra quando o campo oficial Serviço Solicitado - Mapeamento Psicossocial (NR1) vem com valor Mapeamento Psicossocial (NR1)."
                    dataSource="Cards do Roadmap NR-01 no Pipefy"
                    emptyState="Quando não houver cards no recorte, a lista fica vazia."
                  />
                </div>
                <CardDescription>
                  {flowComposition.length} cards no recorte atual. Abra para filtrar por mês, evento, serviço e grupo.
                </CardDescription>
              </div>
            </CardHeader>
            <AccordionContent className="pt-0">
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="space-y-1 text-xs font-medium text-muted-foreground">
                    Serviço
                    <select
                      className="block h-9 w-full rounded-md border border-input bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      value={flowDemandFilter}
                      onChange={(event) => setFlowDemandFilter(event.target.value as DemandFilter)}
                    >
                      <option value="Todos">Todos</option>
                      {demandFilters.map((demand) => (
                        <option key={demand} value={demand}>
                          {viewModel.demandLabels[normalizeDemandKey(demand)] ?? demand}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-medium text-muted-foreground">
                    Evento
                    <select
                      className="block h-9 w-full rounded-md border border-input bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      value={flowStatusFilter}
                      onChange={(event) => setFlowStatusFilter(event.target.value as FlowStatusFilter)}
                    >
                      <option value="Todos">Todos</option>
                      <option value="Iniciado">Iniciado</option>
                      <option value="Completo">Completo</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-medium text-muted-foreground">
                    Mês
                    <select
                      className="block h-9 w-full rounded-md border border-input bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      value={flowMonthFilter}
                      onChange={(event) => setFlowMonthFilter(event.target.value)}
                    >
                      <option value="Todos">Todos</option>
                      {monthOptions.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-medium text-muted-foreground">
                    Grupo
                    <select
                      className="block h-9 w-full rounded-md border border-input bg-background px-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      value={flowGroupFilter}
                      onChange={(event) => setFlowGroupFilter(event.target.value)}
                    >
                      <option value="Todos">Todos</option>
                      {groupOptions.map((group) => (
                        <option key={group} value={group}>
                          {group}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="px-2 py-2">Empresa</th>
                        <th className="px-2 py-2">Serviço</th>
                        <th className="px-2 py-2">Evento</th>
                        <th className="px-2 py-2">Mês</th>
                        <th className="px-2 py-2">Data</th>
                      </tr>
                    </thead>
                    <tbody>
                      {flowCompositionPreview.map((item) => (
                        <tr key={item.id} className="border-b">
                          <td className="px-2 py-2 font-medium">
                            <a
                              href={item.pipefyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-foreground underline-offset-2 hover:text-primary hover:underline"
                              title={`Abrir card ${item.cardId} no Pipefy`}
                            >
                              {item.empresa}
                            </a>
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap gap-1">
                              {item.servicos.map((service) => (
                                <Badge key={service} variant={service === "OUTROS" ? "muted" : "outline"}>
                                  {viewModel.demandLabels[normalizeDemandKey(service)] ?? service}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="px-2 py-2">
                            <Badge variant={item.status === "Completo" ? "default" : "secondary"}>{item.status}</Badge>
                          </td>
                          <td className="px-2 py-2">{item.monthLabel}</td>
                          <td className="px-2 py-2">{formatEventDate(item.eventDate)}</td>
                        </tr>
                      ))}
                      {flowCompositionPreview.length === 0 ? (
                        <tr>
                          <td className="px-2 py-6 text-center text-muted-foreground" colSpan={5}>
                            Nenhum card encontrado para esse recorte.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
                {flowComposition.length > flowCompositionPreview.length ? (
                  <p className="text-xs text-muted-foreground">
                    Mostrando {flowCompositionPreview.length} de {flowComposition.length} cards no recorte.
                  </p>
                ) : null}
              </CardContent>
            </AccordionContent>
          </Card>
        </AccordionItem>
      </Accordion>
    </>
  );
}
