import { isFilled, normalizeText } from "@/src/core/services/pipefy-row.service";
import type { DashboardRow, FlowDemandType, PesquisaSnapshotItem } from "@/src/types/dashboard";

type PesquisaCounts = {
  AEP: number;
  AET: number;
  PSICOSSOCIAL: number;
};

export type PesquisaMetricsSnapshot = {
  status: "ready" | "degraded";
  total: number;
  porTipo: PesquisaCounts;
  laudosEmElaboracaoTotal: number;
  laudosEmElaboracaoPorTipo: PesquisaCounts;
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
  | "Arquivado"
  | "Outras";

export type CompanyKpi = {
  id: string;
  pipefyUrl: string;
  empresa: string;
  grupoEmpresa: string | null;
  servico: string;
  faseAtual: string | null;
  faseProjeto: ProjectPhaseGroup;
  tempoNaFaseDias: number | null;
  visitaAplicavel: boolean;
  visitaAgendada: boolean;
  visitaAgendadaMotivo: string;
  visitaRealizada: boolean;
  visitaRealizadaMotivo: string;
  laudoEmitido: boolean;
  statusPrazo: "Em dia" | "Atraso";
  prazoMotivo: string;
  slaAtualDias: number | null;
  slaAtualLimiteDias: number | null;
};

export type FlowCompositionItem = {
  id: string;
  rootCardId: string;
  cardId: string;
  pipefyUrl: string;
  empresa: string;
  grupoEmpresa: string | null;
  servicos: FlowDemandType[];
  servicoLabel: string;
  status: "Iniciado" | "Completo";
  monthKey: string;
  monthLabel: string;
  eventDate: string | null;
  faseAtual: string | null;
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

function emptyDemandVolume(): Record<FlowDemandType, number> {
  return {
    AEP: 0,
    AET: 0,
    RDT: 0,
    "MAPEAMENTO PSIC.": 0,
    PGR: 0,
    OUTROS: 0,
  };
}

function validDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function firstValidDate(values: Array<string | null | undefined>) {
  return values
    .map(validDate)
    .filter((date): date is Date => Boolean(date))
    .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
}

function demandTypesForJourney(rows: DashboardRow[]) {
  const explicitDemands = new Set<FlowDemandType>();
  rows.forEach((row) => {
    if (row.tipoDemanda !== "OUTROS") explicitDemands.add(row.tipoDemanda);
  });
  if (explicitDemands.size > 0) return Array.from(explicitDemands);

  const demands = new Set<FlowDemandType>();
  rows.forEach((row) => {
    row.serviceDemandTypes?.filter((demand) => demand !== "OUTROS").forEach((demand) => demands.add(demand));
  });

  if (demands.size === 0) {
    rows.forEach((row) => demands.add(row.tipoDemanda));
  }

  return Array.from(demands);
}

function groupRowsByRootCard(rows: DashboardRow[]) {
  return rows.reduce<Map<string, DashboardRow[]>>((acc, row) => {
    const key = row.rootCardId || row.id;
    acc.set(key, [...(acc.get(key) ?? []), row]);
    return acc;
  }, new Map());
}

function buildMonthlyFlowAndDemandVolume(rows: DashboardRow[], monthlyWindow: Array<{ key: string; label: string }>) {
  const monthKeys = new Set(monthlyWindow.map((item) => item.key));
  const monthLabels = new Map(monthlyWindow.map((item) => [item.key, item.label]));
  const iniciadosPorMes: Record<string, number> = {};
  const completosPorMes: Record<string, number> = {};
  const volumeTipoDemanda = emptyDemandVolume();
  const fluxoComposicao: FlowCompositionItem[] = [];

  groupRowsByRootCard(rows).forEach((journeyRows) => {
    const representative = journeyRows.find((row) => row.id === row.rootCardId) ?? journeyRows[0];
    const rootCardId = representative?.rootCardId || representative?.id;
    const servicos = demandTypesForJourney(journeyRows);
    const servicoLabel = servicos.map(demandLabel).join(" + ");

    function addCompositionItem(status: FlowCompositionItem["status"], date: Date | null) {
      const monthKey = toMonthKey(date?.toISOString());
      if (!representative || !rootCardId || !monthKey || !monthKeys.has(monthKey)) return;

      fluxoComposicao.push({
        id: `${rootCardId}-${status.toLowerCase()}`,
        rootCardId,
        cardId: rootCardId,
        pipefyUrl: pipefyCardUrl(rootCardId),
        empresa: representative.empresa,
        grupoEmpresa: representative.grupoEmpresa,
        servicos,
        servicoLabel,
        status,
        monthKey,
        monthLabel: monthLabels.get(monthKey) ?? monthKey,
        eventDate: date?.toISOString() ?? null,
        faseAtual: representative.faseAtual,
      });
    }

    const startDate = firstValidDate(journeyRows.map((row) => row.dataInicioFluxo ?? row.dataSolicitacao));
    const startMonth = toMonthKey(startDate?.toISOString());
    if (startMonth && monthKeys.has(startMonth)) {
      iniciadosPorMes[startMonth] = (iniciadosPorMes[startMonth] ?? 0) + 1;
      demandTypesForJourney(journeyRows).forEach((demand) => {
        volumeTipoDemanda[demand] += 1;
      });
      addCompositionItem("Iniciado", startDate);
    }

    const completionDate = firstValidDate(journeyRows.map((row) => row.dataFinalizacaoCliente));
    const completionMonth = toMonthKey(completionDate?.toISOString());
    if (completionMonth && monthKeys.has(completionMonth)) {
      completosPorMes[completionMonth] = (completosPorMes[completionMonth] ?? 0) + 1;
      addCompositionItem("Completo", completionDate);
    }
  });

  return {
    volumeTipoDemanda,
    fluxoComposicao: fluxoComposicao.sort((a, b) => {
      const dateA = a.eventDate ? new Date(a.eventDate).getTime() : 0;
      const dateB = b.eventDate ? new Date(b.eventDate).getTime() : 0;
      return dateB - dateA;
    }),
    fluxoMensal: monthlyWindow.map(({ key, label }) => ({
      monthKey: key,
      month: label,
      iniciados: iniciadosPorMes[key] ?? 0,
      completos: completosPorMes[key] ?? 0,
    })),
  };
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
  if (fase.includes("arquivo")) return "Arquivado";
  if (
    fase.includes("finalizada") ||
    fase.includes("finalizacao") ||
    fase.includes("finalizado") ||
    fase.includes("concluido")
  ) {
    return "Demanda Finalizada";
  }

  return "Outras";
}

function countBy<T extends string>(items: T[]) {
  return items.reduce<Record<T, number>>((acc, item) => {
    acc[item] = (acc[item] ?? 0) + 1;
    return acc;
  }, {} as Record<T, number>);
}

function demandLabel(demand: FlowDemandType) {
  if (demand === "MAPEAMENTO PSIC.") return "Mapeamento Psic.";
  if (demand === "OUTROS") return "Aguardando definição";
  return demand;
}

function hasVisitStep(demand: FlowDemandType) {
  return demand === "AEP" || demand === "AET" || demand === "MAPEAMENTO PSIC.";
}

function pipefyCardUrl(cardId: string) {
  return `https://app.pipefy.com/open-cards/${cardId}`;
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
  const laudosEmElaboracaoPorTipo: PesquisaCounts = pesquisaSnapshot?.laudosEmElaboracaoPorTipo ?? emptyCounts;
  const cardsAguardandoVisita = rows.filter((row) => {
    return row.nr1Milestones.visitaObrigatoria && !row.nr1Milestones.visitaRealizada;
  });

  const volumeTipoAnaliseMap: Record<string, number> = {};
  rows.forEach((row) => {
    const fallbackEtiqueta = (row.etiqueta ?? "")
      .split(/[;,|]/)
      .map((tag) => tag.trim())
      .find((tag) => tag.length > 0);
    const key = row.tipoAnalise?.trim() || fallbackEtiqueta || "Aguardando definição";
    volumeTipoAnaliseMap[key] = (volumeTipoAnaliseMap[key] ?? 0) + 1;
  });
  const volumeTipoAnalise = Object.entries(volumeTipoAnaliseMap).sort((a, b) => b[1] - a[1]);

  const quorumAtingido = pesquisaSnapshot?.quorumAtingido ?? 0;
  const quorumTotal = pesquisaSnapshot?.quorumTotal ?? 0;
  const tmLaudoCopsoqDias = pesquisaSnapshot?.tmLaudoCopsoqDias ?? null;
  const quorumPercent = quorumTotal > 0 ? Math.round((quorumAtingido / quorumTotal) * 100) : 0;
  const monthlyWindow = lastMonths(6);
  const { fluxoMensal, volumeTipoDemanda, fluxoComposicao } = buildMonthlyFlowAndDemandVolume(rows, monthlyWindow);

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
      const visitaAplicavel = hasVisitStep(row.tipoDemanda);
      const visitaAgendada =
        isFilled(row.diaVisitaPlanejada) ||
        (row.nr1Milestones.visitaObrigatoria && !row.nr1Milestones.visitaRealizada);
      const visitaRealizada = row.nr1Milestones.visitaRealizada;
      const visitaAgendadaMotivo = !visitaAplicavel
        ? "Visita não se aplica a este tipo de serviço."
        : isFilled(row.diaVisitaPlanejada)
          ? "Há data planejada de visita no card."
          : visitaRealizada
            ? "Visita consta como realizada, mas não há data planejada registrada."
            : row.nr1Milestones.visitaObrigatoria
              ? "Visita obrigatória pendente de realização."
              : "Não há data planejada nem visita obrigatória identificada.";
      const visitaRealizadaMotivo = !visitaAplicavel
        ? "Visita não se aplica a este tipo de serviço."
        : visitaRealizada
          ? "Há data de visita realizada ou relatório anexado que confirma a visita."
          : "Não há data de visita realizada nem confirmação por relatório anexado.";
      const laudoEmitido = row.nr1Milestones.laudoEmitido;
      const atraso =
        row.aepAtrasado ||
        row.operational.situacao === "TRAVADO" ||
        (row.nr1Milestones.slaAtualDias !== null &&
          row.nr1Milestones.slaAtualLimiteDias !== null &&
          row.nr1Milestones.slaAtualDias > row.nr1Milestones.slaAtualLimiteDias);
      const statusPrazo: CompanyKpi["statusPrazo"] = atraso ? "Atraso" : "Em dia";
      const prazoMotivo = row.aepAtrasado
        ? "Prazo de entrega do relatório vencido sem laudo emitido."
        : row.operational.situacao === "TRAVADO"
          ? "Situação operacional travada."
          : row.nr1Milestones.slaAtualDias !== null && row.nr1Milestones.slaAtualLimiteDias !== null
            ? `Fase atual com ${row.nr1Milestones.slaAtualDias} de ${row.nr1Milestones.slaAtualLimiteDias} dias úteis de SLA.`
            : "Sem SLA aplicável para a fase atual.";
      return {
        id: row.id,
        pipefyUrl: pipefyCardUrl(row.executionCardId || row.id),
        empresa: row.empresa,
        grupoEmpresa: row.grupoEmpresa,
        servico: demandLabel(row.tipoDemanda),
        faseAtual: row.faseAtual,
        faseProjeto: mapProjectPhaseGroup(row.faseAtual),
        tempoNaFaseDias: row.agingDias,
        visitaAplicavel,
        visitaAgendada,
        visitaAgendadaMotivo,
        visitaRealizada,
        visitaRealizadaMotivo,
        laudoEmitido,
        statusPrazo,
        prazoMotivo,
        slaAtualDias: row.nr1Milestones.slaAtualDias,
        slaAtualLimiteDias: row.nr1Milestones.slaAtualLimiteDias,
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
    qtdLaudosEmElaboracao: pesquisaStatus === "ready" ? (pesquisaSnapshot?.laudosEmElaboracaoTotal ?? 0) : null,
    laudosEmElaboracaoPorTipo,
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
    fluxoComposicao,
    qtdGrupos: gruposValidos.size,
    qtdEmpresas: empresasValidas.size,
    tierDistribution,
    squadDistribution,
    responsavelDistribution,
    faseProjetoDistribution,
    companyKpis,
    companyTotals: {
      visitaAgendada: companyKpis.filter((item) => item.visitaAplicavel && item.visitaAgendada).length,
      visitaRealizada: companyKpis.filter((item) => item.visitaAplicavel && item.visitaRealizada).length,
      laudoEmitido: companyKpis.filter((item) => item.laudoEmitido).length,
      emDia: companyKpis.filter((item) => item.statusPrazo === "Em dia").length,
      atraso: companyKpis.filter((item) => item.statusPrazo === "Atraso").length,
    },
  };
}

export type DashboardBigNumbers = ReturnType<typeof calculateBigNumbers>;
