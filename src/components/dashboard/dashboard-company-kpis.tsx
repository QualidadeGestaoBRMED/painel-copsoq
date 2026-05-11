"use client";

import { KpiInfoTooltip } from "@/src/components/dashboard/kpi-info-tooltip";
import { MetricCard } from "@/src/components/dashboard/metric-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";
import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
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

function ApplicabilityValue({
  applicable,
  value,
  title,
  falseLabel = "Não",
}: {
  applicable: boolean;
  value: boolean;
  title?: string;
  falseLabel?: string;
}) {
  if (!applicable) {
    return (
      <span className="text-muted-foreground" title={title}>
        N/A
      </span>
    );
  }

  return (
    <span className={!value && falseLabel !== "Não" ? "text-muted-foreground" : undefined} title={title}>
      {value ? "Sim" : falseLabel}
    </span>
  );
}

const phaseFormula =
  "Agrupa a fase atual do Pipefy por palavras-chave: formulário/solicitação, análise contratual, triagem, agendamento/visita, aguardando relatórios, elaboração, controle de qualidade, retorno/pendência/cliente, arquivo e finalizado. O restante aparece como Outras.";

const prazoFormula = `Atraso quando prazo do relatório venceu sem laudo ou a fase atual excedeu o SLA. SLAs: visita ${NR1_SLA_DAYS.visita} dias úteis; elaboração ${NR1_SLA_DAYS.elaboracao}; apresentação ${NR1_SLA_DAYS.apresentacao}; aprovação cliente ${NR1_SLA_DAYS.aprovacaoCliente}; PGR ${NR1_SLA_DAYS.pgrElaboracao}.`;
const SLA_REFERENCIA: Array<{ etapa: string; dias: string }> = [
  { etapa: "Agendamento de visita externa", dias: `${NR1_SLA_DAYS.visita} dias úteis` },
  { etapa: "Agendamento AET fora do RJ", dias: `${NR1_SLA_DAYS.agendamentoAetForaRj} dias úteis` },
  { etapa: "COPSOQ — coleta/quórum", dias: `${NR1_SLA_DAYS.copsoqResposta} dias úteis` },
  { etapa: "Elaboração do laudo (AEP/AET)", dias: `${NR1_SLA_DAYS.elaboracao} dias úteis` },
  { etapa: "Apresentação ao cliente", dias: `${NR1_SLA_DAYS.apresentacao} dias úteis` },
  { etapa: "Aprovação cliente", dias: `${NR1_SLA_DAYS.aprovacaoCliente} dias úteis` },
  { etapa: "PGR — elaboração", dias: `${NR1_SLA_DAYS.pgrElaboracao} dias úteis` },
  { etapa: "PGR — apresentação", dias: `${NR1_SLA_DAYS.pgrApresentacao} dia útil` },
];

function PrazoSlaInfo() {
  return (
    <span className="group relative inline-flex items-center">
      <button
        type="button"
        aria-label="Detalhes dos SLAs do projeto"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-primary/60 bg-background/70 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        i
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute right-0 top-full z-50 mt-2 w-80 rounded-md border border-border bg-popover p-3 text-left text-xs text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        <span className="block font-semibold normal-case tracking-normal text-foreground">SLAs do projeto NR-01</span>
        <span className="mt-1 block normal-case tracking-normal text-muted-foreground">
          Tempos máximos esperados por etapa, em dias úteis. Quando o aging da fase atual excede esses
          limites, o card entra como Atraso. Pendência operacional dentro do SLA continua Em dia.
        </span>
        <ul className="mt-2 space-y-1 normal-case tracking-normal">
          {SLA_REFERENCIA.map((item) => (
            <li key={item.etapa} className="flex justify-between gap-2">
              <span className="text-foreground">{item.etapa}</span>
              <span className="whitespace-nowrap text-muted-foreground">{item.dias}</span>
            </li>
          ))}
        </ul>
        <span className="mt-2 block normal-case tracking-normal text-muted-foreground">
          Fonte: <span className="font-mono text-[11px]">src/core/constants/pipefy.constants.ts</span>{" "}
          (NR1_SLA_DAYS).
        </span>
      </span>
    </span>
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
              description="Quantidade de linhas operacionais com etapa de visita aplicável e visita planejada ou obrigatória ainda não realizada."
              formula="Aplicável para AEP, AET e Mapeamento Psicossocial. Conta diaVisitaPlanejada preenchido OU (visitaObrigatoria=true E visitaRealizada=false). Se houver visita realizada sem data planejada, a linha mostra Sem registro."
            />
          </MetricCard.Title>
          <MetricCard.Value>{metrics.companyTotals.visitaAgendada}</MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            Visita realizada
            <Sheet2Info
              title="Visita realizada"
              description="Quantidade de linhas operacionais com etapa de visita aplicável e visita técnica realizada ou confirmada por relatório anexado."
              formula="Aplicável para AEP, AET e Mapeamento Psicossocial. Conta visitaTecnica preenchida OU anexar_relat_rio_elaborado preenchido."
            />
          </MetricCard.Title>
          <MetricCard.Value>{metrics.companyTotals.visitaRealizada}</MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            Laudo emitido
            <Sheet2Info
              title="Laudo emitido"
              description="Quantidade de linhas operacionais com relatório/laudo anexado no card."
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
              description="Jornadas sem prazo de relatório vencido, sem situação operacional travada e dentro do SLA aplicável à fase atual."
              formula={`NOT atraso. ${prazoFormula}`}
            />
          </MetricCard.Title>
          <MetricCard.Value>{metrics.companyTotals.emDia}</MetricCard.Value>
        </MetricCard>
        <MetricCard>
          <MetricCard.Title className="inline-flex items-center gap-2">
            Atraso
            <Sheet2Info
              title="Atraso"
              description="Jornadas com algum sinal objetivo de atraso no prazo do relatório, status operacional ou SLA da fase atual."
              formula={prazoFormula}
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
        <CardHeader>
          <CardTitle className="text-base">Linhas operacionais</CardTitle>
          <CardDescription>Esta visão é por card/demanda.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="max-h-[440px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2">Empresa</th>
                  <th className="px-2 py-2">Grupo</th>
                  <th className="px-2 py-2">Serviço</th>
                  <th className="px-2 py-2">
                    <span className="inline-flex items-center gap-1">
                      Fase
                      <Sheet2Info
                        title="Fase"
                        description="Macrofase calculada a partir da fase atual do card no Pipefy. Quando a fase bruta não encaixa em nenhuma regra conhecida, aparece como Outras."
                        formula={phaseFormula}
                      />
                    </span>
                  </th>
                  <th className="px-2 py-2">Tempo na fase</th>
                  <th className="px-2 py-2">Visita agendada</th>
                  <th className="px-2 py-2">Visita realizada</th>
                  <th className="px-2 py-2">Laudo emitido</th>
                  <th className="px-2 py-2">
                    <span className="inline-flex items-center gap-1">
                      Prazo
                      <PrazoSlaInfo />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.companyKpis.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="px-2 py-2 font-medium">
                      <a
                        href={item.pipefyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-foreground underline-offset-2 hover:text-primary hover:underline"
                        title={`Abrir card ${item.id} no Pipefy`}
                      >
                        {item.empresa}
                      </a>
                    </td>
                    <td className="px-2 py-2">{item.grupoEmpresa ?? "-"}</td>
                    <td className="px-2 py-2">{item.servico}</td>
                    <td className="px-2 py-2">
                      <div>{item.faseProjeto}</div>
                      {item.faseProjeto === "Outras" && item.faseAtual ? (
                        <div className="mt-0.5 text-xs text-muted-foreground">{item.faseAtual}</div>
                      ) : null}
                    </td>
                    <td className="px-2 py-2">
                      {item.tempoNaFaseDias ?? "-"}
                      {item.tempoNaFaseDias !== null ? " dias úteis" : ""}
                    </td>
                    <td className="px-2 py-2">
                      <ApplicabilityValue
                        applicable={item.visitaAplicavel}
                        value={item.visitaAgendada}
                        title={item.visitaAgendadaMotivo}
                        falseLabel={item.visitaRealizada ? "Sem registro" : "Não"}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <ApplicabilityValue
                        applicable={item.visitaAplicavel}
                        value={item.visitaRealizada}
                        title={item.visitaRealizadaMotivo}
                      />
                    </td>
                    <td className="px-2 py-2">{item.laudoEmitido ? "Sim" : "Não"}</td>
                    <td className="px-2 py-2">
                      <span
                        title={item.prazoMotivo}
                        className={cn(
                          "inline-flex rounded px-2 py-0.5 text-xs",
                          item.statusPrazo === "Em dia" ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive",
                        )}
                      >
                        {item.statusPrazo}
                      </span>
                      {item.slaAtualDias !== null && item.slaAtualLimiteDias !== null ? (
                        <div className="mt-1 text-xs text-muted-foreground">
                          SLA {item.slaAtualDias}/{item.slaAtualLimiteDias} dias úteis
                        </div>
                      ) : null}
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
