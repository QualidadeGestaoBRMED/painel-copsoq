import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

export function normalizeDemandKey(value: string) {
  return value.toLowerCase().replace(/\W+/g, "_");
}

export function buildDashboardBigNumberViewModel(metrics: DashboardBigNumbers) {
  // RDT foi removido da visão do painel; mantemos no domínio, mas ignoramos aqui.
  const { RDT: _ignoredRdt, ...demandValues } = metrics.volumeTipoDemanda;

  return {
    pesquisaUnavailable: metrics.pesquisaSourceStatus !== "ready",
    quorumUnavailable: metrics.pesquisaSourceStatus !== "ready",
    quorumData: [
      { name: "Atingido", qtd: metrics.quorumAtingido ?? 0 },
      { name: "Pendente", qtd: Math.max((metrics.quorumTotal ?? 0) - (metrics.quorumAtingido ?? 0), 0) },
    ],
    pesquisasAtivasTipoData: [
      { tipo: "AEP", qtd: metrics.pesquisasAtivasPorTipo.AEP },
      { tipo: "AET", qtd: metrics.pesquisasAtivasPorTipo.AET },
      { tipo: "PSICOSSOCIAL", qtd: metrics.pesquisasAtivasPorTipo.PSICOSSOCIAL },
    ],
    laudosEmElaboracaoTipoData: [
      { tipo: "AEP", qtd: metrics.laudosEmElaboracaoPorTipo.AEP },
      { tipo: "AET", qtd: metrics.laudosEmElaboracaoPorTipo.AET },
      { tipo: "PSICOSSOCIAL", qtd: metrics.laudosEmElaboracaoPorTipo.PSICOSSOCIAL },
    ],
    demandData: Object.entries(demandValues)
      .map(([key, value]) => ({
        key,
        keyId: normalizeDemandKey(key),
        value,
        fill: `var(--color-${normalizeDemandKey(key)})`,
      }))
      .sort((a, b) => b.value - a.value),
    monthlyLabels: {
      iniciados: "Iniciados",
      completos: "Completos",
    } as Record<string, string>,
    demandLabels: {
      aep: "AEP",
      aet: "AET",
      mapeamento_psic_: "Mapeamento Psic.",
      pgr: "PGR",
      outros: "Serviços não iniciados",
    } as Record<string, string>,
  };
}

export type DashboardBigNumberViewModel = ReturnType<typeof buildDashboardBigNumberViewModel>;
