import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

export function normalizeDemandKey(value: string) {
  return value.toLowerCase().replace(/\W+/g, "_");
}

export function buildDashboardBigNumberViewModel(metrics: DashboardBigNumbers) {
  const demandValues = {
    ...metrics.volumeTipoDemanda,
    "NÃO CLASSIFICADO": (metrics.volumeTipoDemanda.OUTROS ?? 0) + (metrics.volumeTipoDemanda.PGR ?? 0),
  };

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
    copsoqEmAndamentoTipoData: [
      { tipo: "AEP", qtd: metrics.copsoqEmAndamentoPorTipo.AEP },
      { tipo: "AET", qtd: metrics.copsoqEmAndamentoPorTipo.AET },
      { tipo: "PSICOSSOCIAL", qtd: metrics.copsoqEmAndamentoPorTipo.PSICOSSOCIAL },
    ],
    demandData: Object.entries(demandValues)
      .filter(([key]) => key !== "OUTROS" && key !== "PGR")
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
      rdt: "RDT",
      mapeamento_psic_: "Mapeamento Psic.",
      n_o_classificado: "Não classificado",
    } as Record<string, string>,
  };
}

export type DashboardBigNumberViewModel = ReturnType<typeof buildDashboardBigNumberViewModel>;
