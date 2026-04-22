"use client";

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";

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
import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

type Props = {
  metrics: DashboardBigNumbers;
};

export function DashboardBigNumbers({ metrics }: Props) {
  const normalizeDemandKey = (value: string) => value.toLowerCase().replace(/\W+/g, "_");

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
    { name: "Atingido", qtd: metrics.quorumAtingido },
    { name: "Pendente", qtd: Math.max(metrics.quorumTotal - metrics.quorumAtingido, 0) },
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

  return (
    <section className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard>
          <MetricCard.Title>Pesquisas ativas</MetricCard.Title>
          <MetricCard.Value>{metrics.qtdPesquisasAtivas}</MetricCard.Value>
          <ChartContainer config={pesquisasAtivasTipoConfig} className="mt-3 h-24 w-full">
            <BarChart accessibilityLayer data={pesquisasAtivasTipoData} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="tipo" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={26} />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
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
          <MetricCard.Title>Cards aguardando visita externa</MetricCard.Title>
          <MetricCard.Value>{metrics.qtdAguardandoVisita}</MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title>TM Elaboração Laudo</MetricCard.Title>
          <MetricCard.Value>
            {metrics.tmElaboracaoLaudo ?? "-"}
            {metrics.tmElaboracaoLaudo !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title>TM Elaboração AET/AEP</MetricCard.Title>
          <MetricCard.Value>
            {metrics.tmElaboracaoAetAep ?? "-"}
            {metrics.tmElaboracaoAetAep !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title>TM Elaboração Relatório Visita Externa</MetricCard.Title>
          <MetricCard.Value>
            {metrics.tmElaboracaoRelatorioVisita ?? "-"}
            {metrics.tmElaboracaoRelatorioVisita !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title>Ciclo de vida AEP → finalização cliente</MetricCard.Title>
          <MetricCard.Value>
            {metrics.cicloVidaAep ?? "-"}
            {metrics.cicloVidaAep !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title>Ciclo de vida AET → finalização cliente</MetricCard.Title>
          <MetricCard.Value>
            {metrics.cicloVidaAet ?? "-"}
            {metrics.cicloVidaAet !== null ? " dias" : ""}
          </MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title>% Quórum atingido x total em pesquisa ativa</MetricCard.Title>
          <MetricCard.Value>
            {metrics.quorumPercent}%{" "}
            <span className="text-base text-muted-foreground">
              ({metrics.quorumAtingido}/{metrics.quorumTotal})
            </span>
          </MetricCard.Value>
          <ChartContainer config={quorumConfig} className="mt-3 h-28 w-full">
            <BarChart accessibilityLayer data={quorumData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={30} />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    formatter={(value) => [`${value.toLocaleString("pt-BR")} cards`, "Quantidade"]}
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
            <CardTitle>Iniciados x Completos</CardTitle>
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
            <CardTitle>Volume por Tipo de Demanda</CardTitle>
            <CardDescription>AEP, AET, RDT, Mapeamento e Outros</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 pb-0">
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
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
