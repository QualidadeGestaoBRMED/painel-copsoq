"use client";

import { KpiInfoTooltip } from "@/src/components/dashboard/kpi-info-tooltip";
import { MetricCard } from "@/src/components/dashboard/metric-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";
import { cn } from "@/src/lib/utils";

type Props = {
  metrics: DashboardBigNumbers;
  animating?: boolean;
};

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

export function DashboardCompanyKpis({ metrics, animating = false }: Props) {
  return (
    <div
      className={cn(
        "space-y-4 transition-all duration-200 ease-out",
        animating ? "translate-y-1 opacity-70" : "translate-y-0 opacity-100",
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
                          item.statusPrazo === "Em dia" ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive",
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
  );
}
