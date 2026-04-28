import { isFilled, normalizeText } from "@/src/core/services/pipefy-row.service";
import { buildDemandVolumeByJourney } from "@/src/core/services/nr1-flow.service";
import type { DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";

type PesquisaCounts = {
  AEP: number;
  AET: number;
  PSICOSSOCIAL: number;
};

export type PesquisaMetricsSnapshot = {
  status: "ready" | "degraded";
  total: number;
  porTipo: PesquisaCounts;
  emAndamentoTotal: number;
  emAndamentoPorTipo: PesquisaCounts;
  quorumAtingido: number;
  quorumTotal: number;
  tmLaudoCopsoqDias: number | null;
  items: PesquisaSnapshotItem[];
};

type ProjectPhaseGroup =
  | "Formulário Inicial"
  | "Análise Contratual"
  | "Triagem Técnica"
  | "Agendamento de Visita"
  | "Aguardando Relatórios"
  | "Demanda em Elaboração"
  | "Controle de Qualidade"
  | "Aguardando Cliente"
  | "Demanda Finalizada"
  | "Outras";

export type CompanyKpi = {
  id: string;
  empresa: string;
  grupoEmpresa: string | null;
  faseProjeto: ProjectPhaseGroup;
  tempoNaFaseDias: number | null;
  visitaAgendada: boolean;
  visitaRealizada: boolean;
  laudoEmitido: boolean;
  statusPrazo: "Em dia" | "Atraso";
};

function avgNumbers(values: Array<number | null | undefined>) {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!valid.length) return null;
  return Math.round(valid.reduce((acc, value) => acc + value, 0) / valid.length);
}

function toMonthKey(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

function lastMonths(amount: number) {
  const now = new Date();
  const out: Array<{ key: string; label: string }> = [];
  for (let index = amount - 1; index >= 0; index -= 1) {
    const ref = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const month = String(ref.getMonth() + 1).padStart(2, "0");
    const key = `${ref.getFullYear()}-${month}`;
    const label = ref.toLocaleString("pt-BR", { month: "short" }).replace(".", "");
    out.push({ key, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return out;
}

function mapProjectPhaseGroup(faseAtual: string | null): ProjectPhaseGroup {
  const fase = normalizeText(faseAtual);

  if (fase.includes("formulario") || fase.includes("solicitacao")) return "Formulário Inicial";
  if (fase.includes("analise contratual")) return "Análise Contratual";
  if (fase.includes("triagem")) return "Triagem Técnica";
  if (fase.includes("agend") || fase.includes("visita")) return "Agendamento de Visita";
  if (fase.includes("aguardando relatorio")) return "Aguardando Relatórios";
  if (fase.includes("elaboracao") || fase.includes("demanda em elaboracao")) return "Demanda em Elaboração";
  if (fase.includes("controle de qualidade") || fase.includes("rejeitado")) return "Controle de Qualidade";
  if (fase.includes("retorno") || fase.includes("pendencia") || fase.includes("cliente")) return "Aguardando Cliente";
  if (fase.includes("finalizada") || fase.includes("finalizacao") || fase.includes("finalizado")) return "Demanda Finalizada";

  return "Outras";
}

function countBy<T extends string>(items: T[]) {
  return items.reduce<Record<T, number>>((acc, item) => {
    acc[item] = (acc[item] ?? 0) + 1;
    return acc;
  }, {} as Record<T, number>);
}

export function calculateBigNumbers(rows: DashboardRow[], pesquisaSnapshot?: PesquisaMetricsSnapshot | null) {
  const rowsEmElaboracao = rows.filter(
    (row) =>
      (row.tipoDemanda === "AEP" || row.tipoDemanda === "AET") &&
      !row.operational.stepper.some((step) => step.key === "pgr" && step.status === "concluido"),
  );
  const pesquisaStatus = pesquisaSnapshot?.status ?? "degraded";
  const emptyCounts: PesquisaCounts = {
    AEP: 0,
    AET: 0,
    PSICOSSOCIAL: 0,
  };
  const pesquisasAtivasPorTipo: PesquisaCounts = pesquisaSnapshot?.porTipo ?? emptyCounts;
  const copsoqEmAndamentoPorTipo: PesquisaCounts = pesquisaSnapshot?.emAndamentoPorTipo ?? emptyCounts;
  const cardsAguardandoVisita = rows.filter((row) => {
    return row.nr1Milestones.visitaObrigatoria && !row.nr1Milestones.visitaRealizada;
  });

  const volumeTipoAnaliseMap: Record<string, number> = {};
  rows.forEach((row) => {
    const fallbackEtiqueta = (row.etiqueta ?? "")
      .split(/[;,|]/)
      .map((tag) => tag.trim())
      .find((tag) => tag.length > 0);
    const key = row.tipoAnalise?.trim() || fallbackEtiqueta || "Não classificado";
    volumeTipoAnaliseMap[key] = (volumeTipoAnaliseMap[key] ?? 0) + 1;
  });
  const volumeTipoAnalise = Object.entries(volumeTipoAnaliseMap).sort((a, b) => b[1] - a[1]);

  const volumeTipoDemanda = buildDemandVolumeByJourney(rows, pesquisaSnapshot?.items ?? []);

  const quorumAtingido = pesquisaSnapshot?.quorumAtingido ?? 0;
  const quorumTotal = pesquisaSnapshot?.quorumTotal ?? 0;
  const tmLaudoCopsoqDias = pesquisaSnapshot?.tmLaudoCopsoqDias ?? null;
  const quorumPercent = quorumTotal > 0 ? Math.round((quorumAtingido / quorumTotal) * 100) : 0;
  const monthlyWindow = lastMonths(6);
  const iniciadosPorMes = rows.reduce<Record<string, number>>((acc, row) => {
    const key = toMonthKey(row.dataInicioFluxo ?? row.dataSolicitacao);
    if (!key) return acc;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const completosPorMes = rows.reduce<Record<string, number>>((acc, row) => {
    const key = toMonthKey(row.dataFinalizacaoCliente);
    if (!key) return acc;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const fluxoMensal = monthlyWindow.map(({ key, label }) => ({
    month: label,
    iniciados: iniciadosPorMes[key] ?? 0,
    completos: completosPorMes[key] ?? 0,
  }));

  const gruposValidos = new Set(
    rows.map((row) => String(row.grupoEmpresa ?? "").trim()).filter((value) => value.length > 0),
  );
  const empresasValidas = new Set(rows.map((row) => row.empresa.trim()).filter((value) => value.length > 0));

  const tierDistribution = Object.entries(
    countBy(
      rows
        .map((row) => String(row.tier ?? "Não informado").trim() || "Não informado")
        .filter((value): value is string => Boolean(value)),
    ),
  ).sort((a, b) => b[1] - a[1]);

  const squadDistribution = Object.entries(
    countBy(
      rows
        .map((row) => String(row.squad ?? "Não informado").trim() || "Não informado")
        .filter((value): value is string => Boolean(value)),
    ),
  ).sort((a, b) => b[1] - a[1]);

  const responsavelDistribution = Object.entries(
    countBy(
      rows
        .map((row) => String(row.responsavelElaboracao ?? "Não informado").trim() || "Não informado")
        .filter((value): value is string => Boolean(value)),
    ),
  ).sort((a, b) => b[1] - a[1]);

  const faseProjetoDistribution = Object.entries(countBy(rows.map((row) => mapProjectPhaseGroup(row.faseAtual)))).sort(
    (a, b) => b[1] - a[1],
  ) as Array<[ProjectPhaseGroup, number]>;

  const companyKpis: CompanyKpi[] = rows
    .map((row) => {
      const visitaAgendada =
        isFilled(row.diaVisitaPlanejada) ||
        (row.nr1Milestones.visitaObrigatoria && !row.nr1Milestones.visitaRealizada);
      const visitaRealizada = row.nr1Milestones.visitaRealizada;
      const laudoEmitido = row.nr1Milestones.laudoEmitido;
      const atraso =
        row.aepAtrasado ||
        row.operational.situacao === "TRAVADO" ||
        (row.nr1Milestones.slaAtualDias !== null &&
          row.nr1Milestones.slaAtualLimiteDias !== null &&
          row.nr1Milestones.slaAtualDias > row.nr1Milestones.slaAtualLimiteDias);
      const statusPrazo: CompanyKpi["statusPrazo"] = atraso ? "Atraso" : "Em dia";
      return {
        id: row.id,
        empresa: row.empresa,
        grupoEmpresa: row.grupoEmpresa,
        faseProjeto: mapProjectPhaseGroup(row.faseAtual),
        tempoNaFaseDias: row.agingDias,
        visitaAgendada,
        visitaRealizada,
        laudoEmitido,
        statusPrazo,
      };
    })
    .sort((a, b) => {
      const atrasoA = a.statusPrazo === "Atraso" ? 0 : 1;
      const atrasoB = b.statusPrazo === "Atraso" ? 0 : 1;
      if (atrasoA !== atrasoB) return atrasoA - atrasoB;
      return (b.tempoNaFaseDias ?? 0) - (a.tempoNaFaseDias ?? 0);
    });

  return {
    pesquisaSourceStatus: pesquisaStatus,
    qtdAepOuAtsElaboracao: rowsEmElaboracao.length,
    qtdPesquisasAtivas: pesquisaStatus === "ready" ? (pesquisaSnapshot?.total ?? 0) : null,
    pesquisasAtivasPorTipo,
    qtdCopsoqEmAndamento: pesquisaStatus === "ready" ? (pesquisaSnapshot?.emAndamentoTotal ?? 0) : null,
    copsoqEmAndamentoPorTipo,
    qtdAguardandoVisita: cardsAguardandoVisita.length,
    tmElaboracaoLaudo: tmLaudoCopsoqDias,
    tmElaboracaoAetAep: avgNumbers(rows.map((row) => row.tmElaboracaoAetAepDias)),
    tmElaboracaoRelatorioVisita: avgNumbers(rows.map((row) => row.tmElaboracaoRelatorioVisitaDias)),
    cicloVidaAep: avgNumbers(rows.map((row) => row.cicloAepFinalizadoDias)),
    cicloVidaAet: avgNumbers(rows.map((row) => row.cicloAetFinalizadoDias)),
    quorumAtingido: pesquisaStatus === "ready" ? quorumAtingido : null,
    quorumTotal: pesquisaStatus === "ready" ? quorumTotal : null,
    quorumPercent: pesquisaStatus === "ready" ? quorumPercent : null,
    volumeTipoAnalise,
    volumeTipoDemanda,
    fluxoMensal,
    qtdGrupos: gruposValidos.size,
    qtdEmpresas: empresasValidas.size,
    tierDistribution,
    squadDistribution,
    responsavelDistribution,
    faseProjetoDistribution,
    companyKpis,
    companyTotals: {
      visitaAgendada: companyKpis.filter((item) => item.visitaAgendada).length,
      visitaRealizada: companyKpis.filter((item) => item.visitaRealizada).length,
      laudoEmitido: companyKpis.filter((item) => item.laudoEmitido).length,
      emDia: companyKpis.filter((item) => item.statusPrazo === "Em dia").length,
      atraso: companyKpis.filter((item) => item.statusPrazo === "Atraso").length,
    },
  };
}

export type DashboardBigNumbers = ReturnType<typeof calculateBigNumbers>;
