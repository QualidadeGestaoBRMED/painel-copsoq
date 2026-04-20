import { MetricCard } from "@/src/components/dashboard/metric-card";
import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

type Props = {
  metrics: DashboardBigNumbers;
};

export function DashboardBigNumbers({ metrics }: Props) {
  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard>
        <MetricCard.Title>Qtd. AEP/AET em elaboração</MetricCard.Title>
        <MetricCard.Value>{metrics.qtdAepOuAtsElaboracao}</MetricCard.Value>
      </MetricCard>
      <MetricCard>
        <MetricCard.Title>Pesquisas sem quórum</MetricCard.Title>
        <MetricCard.Value>{metrics.qtdPesquisasSemQuorum}</MetricCard.Value>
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
        <MetricCard.Title>% Quórum atingido x total em pesquisa</MetricCard.Title>
        <MetricCard.Value>
          {metrics.quorumPercent}%{" "}
          <span className="text-base text-muted-foreground">
            ({metrics.quorumAtingido}/{metrics.quorumTotal})
          </span>
        </MetricCard.Value>
      </MetricCard>
      <MetricCard>
        <MetricCard.Title>Volume por tipo de análise</MetricCard.Title>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {metrics.volumeTipoAnalise.slice(0, 5).map(([name, qtd]) => (
            <span key={name} className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs">
              {name}: {qtd}
            </span>
          ))}
        </div>
      </MetricCard>
      <MetricCard>
        <MetricCard.Title>Volume por tipo (AEP, AET, RDT, Mapeamento Psic.)</MetricCard.Title>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.entries(metrics.volumeTipoDemanda).map(([name, qtd]) => (
            <span key={name} className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs">
              {name}: {qtd}
            </span>
          ))}
        </div>
      </MetricCard>
    </section>
  );
}

