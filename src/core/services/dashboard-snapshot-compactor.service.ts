import type { DashboardRow, PesquisaSnapshotItem } from "@/src/types/dashboard";
import type { DashboardBigNumbers } from "@/src/core/services/dashboard-metrics.service";

// Estrutura mínima que o compactor precisa — aceita PesquisaSnapshotPayload (cache) ou PesquisaMetricsSnapshot (UI).
type PesquisaItemsBag = { items: PesquisaSnapshotItem[] } | null | undefined;

import { PIPEFY_BASE_URL } from "@/src/core/utils/pipefy";
// Limites grandes apenas como salvaguarda — o snapshot vai do cliente ao servidor (não direto pro LLM).
// O LLM acessa o snapshot completo via tool calling, sem precisar caber no contexto do modelo.
const MAX_DEMANDS = 5000;
const MAX_PESQUISAS = 5000;

export type CompactDemand = {
  id: string;
  empresa: string;
  grupoEmpresa: string | null;
  tier: string | null;
  squad: string | null;
  etiqueta: string | null;
  tipoDemanda: DashboardRow["tipoDemanda"];
  servico: string;
  faseAtual: string | null;
  agingDias: number | null;
  leadTimeTotalDias: number;
  visitaObrigatoria: boolean;
  visitaRealizada: boolean;
  diaVisitaPlanejada: string | null;
  dataVisitaRealizada: string | null;
  quorumAtingido: boolean | null;
  laudoEmitido: boolean;
  dataSolicitacao: string | null;
  dataInicioFluxo: string | null;
  dataApresentacao: string | null;
  dataFinalizacaoCliente: string | null;
  entregaPrevistaAep: string | null;
  aepAtrasado: boolean;
  statusPrazo: "No prazo" | "Atraso";
  situacao: "SAUDAVEL" | "TRAVADO";
  statusSaude: string;
  responsavelElaboracao: string | null;
  gestorConta: string;
  pipefyUrl: string;
};

export type CompactPesquisa = {
  id: string;
  empresa: string | null;
  grupoEmpresa: string | null;
  tier: string | null;
  squad: string | null;
  tipo: PesquisaSnapshotItem["tipo"];
  faseAtual: string | null;
  isColetaAtiva: boolean;
  isLaudoEmElaboracao: boolean;
  quorumAtingido: boolean | null;
  tempoNaFaseAtualDias: number | null;
  tmLaudoQuestionarioDias: number | null;
  responsavelElaboracao: string | null;
  gestorConta: string | null;
  pipefyUrl: string;
};

export type CompactBigNumbers = {
  qtdEmpresas: number;
  qtdGrupos: number;
  qtdAepOuAtsElaboracao: number;
  qtdPesquisasAtivas: number | null;
  qtdLaudosEmElaboracao: number | null;
  qtdAguardandoVisita: number;
  tmElaboracaoLaudoDiasUteis: number | null;
  tmElaboracaoAetAepDiasUteis: number | null;
  tmRelatorioVisitaDiasUteis: number | null;
  cicloVidaAepDias: number | null;
  cicloVidaAetDias: number | null;
  quorumAtingido: number | null;
  quorumTotal: number | null;
  quorumPercent: number | null;
  volumeTipoDemanda: Record<string, number>;
};

export type CompactSnapshot = {
  resumoFiltro: {
    totalDemandas: number;
    totalPesquisas: number;
    geradoEm: string;
    truncadoDemandas: boolean;
    truncadoPesquisas: boolean;
  };
  // Totais do painel SEM filtros aplicados — referência para comparar com o recorte filtrado.
  // Útil quando uma pergunta retorna 0 no filtrado mas o item existe globalmente.
  totaisDoPainel: {
    demandasTotal: number;
    pesquisasTotal: number;
    demandasPorFase: Record<string, number>;
    pesquisasPorFase: Record<string, number>;
    pesquisasPorTipo: Record<string, number>;
    snapshotAtualizadoEm: string | null;
    snapshotIdadeMinutos: number | null;
  };
  bigNumbers: CompactBigNumbers;
  demandas: CompactDemand[];
  pesquisas: CompactPesquisa[];
};

function pipefyUrl(cardId: string) {
  return `${PIPEFY_BASE_URL}/${cardId}`;
}

function rowAtraso(row: DashboardRow): boolean {
  if (row.aepAtrasado) return true;
  if (row.operational.situacao === "TRAVADO") return true;
  const sla = row.nr1Milestones.slaAtualDias;
  const limite = row.nr1Milestones.slaAtualLimiteDias;
  if (sla !== null && limite !== null && sla > limite) return true;
  return false;
}

function compactDemand(row: DashboardRow): CompactDemand {
  return {
    id: row.id,
    empresa: row.empresa,
    grupoEmpresa: row.grupoEmpresa,
    tier: row.tier,
    squad: row.squad,
    etiqueta: row.etiqueta,
    tipoDemanda: row.tipoDemanda,
    servico: row.servicePackageLabel,
    faseAtual: row.faseAtual,
    agingDias: row.agingDias,
    leadTimeTotalDias: row.leadTimeTotalDays,
    visitaObrigatoria: row.visitaObrigatoria,
    visitaRealizada: row.nr1Milestones.visitaRealizada,
    diaVisitaPlanejada: row.diaVisitaPlanejada,
    dataVisitaRealizada: row.visitaTecnica,
    quorumAtingido: row.quorumAtingido,
    laudoEmitido: row.nr1Milestones.laudoEmitido,
    dataSolicitacao: row.dataSolicitacao,
    dataInicioFluxo: row.dataInicioFluxo,
    dataApresentacao: row.dataApresentacao,
    dataFinalizacaoCliente: row.dataFinalizacaoCliente,
    entregaPrevistaAep: row.entregaPrevistaAep,
    aepAtrasado: row.aepAtrasado,
    statusPrazo: rowAtraso(row) ? "Atraso" : "No prazo",
    situacao: row.operational.situacao,
    statusSaude: row.operational.statusSaude,
    responsavelElaboracao: row.responsavelElaboracao,
    gestorConta: row.gestorConta,
    pipefyUrl: pipefyUrl(row.executionCardId || row.id),
  };
}

function compactPesquisa(item: PesquisaSnapshotItem): CompactPesquisa {
  return {
    id: item.id,
    empresa: item.empresa,
    grupoEmpresa: item.grupoEmpresa,
    tier: item.tier,
    squad: item.squad,
    tipo: item.tipo,
    faseAtual: item.faseAtual,
    isColetaAtiva: item.isColetaAtiva,
    isLaudoEmElaboracao: item.isLaudoEmElaboracao,
    quorumAtingido: item.quorumAtingido,
    tempoNaFaseAtualDias: item.tempoNaFaseAtualDias,
    tmLaudoQuestionarioDias: item.tmLaudoCopsoqDias,
    responsavelElaboracao: item.responsavelElaboracao,
    gestorConta: item.gestorConta,
    pipefyUrl: pipefyUrl(item.id),
  };
}

function compactBigNumbers(big: DashboardBigNumbers | null | undefined): CompactBigNumbers {
  if (!big) {
    return {
      qtdEmpresas: 0,
      qtdGrupos: 0,
      qtdAepOuAtsElaboracao: 0,
      qtdPesquisasAtivas: null,
      qtdLaudosEmElaboracao: null,
      qtdAguardandoVisita: 0,
      tmElaboracaoLaudoDiasUteis: null,
      tmElaboracaoAetAepDiasUteis: null,
      tmRelatorioVisitaDiasUteis: null,
      cicloVidaAepDias: null,
      cicloVidaAetDias: null,
      quorumAtingido: null,
      quorumTotal: null,
      quorumPercent: null,
      volumeTipoDemanda: {},
    };
  }
  return {
    qtdEmpresas: big.qtdEmpresas,
    qtdGrupos: big.qtdGrupos,
    qtdAepOuAtsElaboracao: big.qtdAepOuAtsElaboracao,
    qtdPesquisasAtivas: big.qtdPesquisasAtivas,
    qtdLaudosEmElaboracao: big.qtdLaudosEmElaboracao,
    qtdAguardandoVisita: big.qtdAguardandoVisita,
    tmElaboracaoLaudoDiasUteis: big.tmElaboracaoLaudo,
    tmElaboracaoAetAepDiasUteis: big.tmElaboracaoAetAep,
    tmRelatorioVisitaDiasUteis: big.tmElaboracaoRelatorioVisita,
    cicloVidaAepDias: big.cicloVidaAep,
    cicloVidaAetDias: big.cicloVidaAet,
    quorumAtingido: big.quorumAtingido,
    quorumTotal: big.quorumTotal,
    quorumPercent: big.quorumPercent,
    volumeTipoDemanda: big.volumeTipoDemanda,
  };
}

// Prioriza demandas mais "interessantes" para análise quando o recorte excede MAX_DEMANDS:
// travadas, AEP atrasado, com aging maior. O LLM vê os casos que mais importam.
function rankDemand(row: DashboardRow): number {
  let score = 0;
  if (row.operational.situacao === "TRAVADO") score += 1000;
  if (row.aepAtrasado) score += 500;
  score += row.agingDias ?? 0;
  return score;
}

type FullSnapshotInput = {
  filteredRows: DashboardRow[];
  pesquisaSnapshotFiltrado: PesquisaItemsBag;
  bigNumbers: DashboardBigNumbers | null;
  // Dados sem filtros: usados para popular `totaisDoPainel` (referência global).
  allRows: DashboardRow[];
  pesquisaSnapshotCompleto: PesquisaItemsBag;
  snapshotAtualizadoEm: string | null;
};

function countByKey<T>(items: T[], keyFn: (item: T) => string | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const raw = keyFn(item);
    const key = raw === null || raw === undefined || raw === "" ? "(sem valor)" : String(raw);
    out[key] = (out[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

export function compactDashboardSnapshot(input: FullSnapshotInput): CompactSnapshot {
  const { filteredRows, pesquisaSnapshotFiltrado, bigNumbers, allRows, pesquisaSnapshotCompleto, snapshotAtualizadoEm } =
    input;
  const sortedRows = [...filteredRows].sort((a, b) => rankDemand(b) - rankDemand(a));
  const demandasFonte = sortedRows.slice(0, MAX_DEMANDS);
  const pesquisasFonte = (pesquisaSnapshotFiltrado?.items ?? []).slice(0, MAX_PESQUISAS);

  const allPesquisas = pesquisaSnapshotCompleto?.items ?? [];
  const idadeMinutos = snapshotAtualizadoEm
    ? Math.max(0, Math.round((Date.now() - new Date(snapshotAtualizadoEm).getTime()) / 60000))
    : null;

  return {
    resumoFiltro: {
      totalDemandas: filteredRows.length,
      totalPesquisas: pesquisaSnapshotFiltrado?.items.length ?? 0,
      geradoEm: new Date().toISOString(),
      truncadoDemandas: filteredRows.length > MAX_DEMANDS,
      truncadoPesquisas: (pesquisaSnapshotFiltrado?.items.length ?? 0) > MAX_PESQUISAS,
    },
    totaisDoPainel: {
      demandasTotal: allRows.length,
      pesquisasTotal: allPesquisas.length,
      demandasPorFase: countByKey(allRows, (row) => row.faseAtual),
      pesquisasPorFase: countByKey(allPesquisas, (item) => item.faseAtual),
      pesquisasPorTipo: countByKey(allPesquisas, (item) => item.tipo),
      snapshotAtualizadoEm: snapshotAtualizadoEm,
      snapshotIdadeMinutos: idadeMinutos,
    },
    bigNumbers: compactBigNumbers(bigNumbers),
    demandas: demandasFonte.map(compactDemand),
    pesquisas: pesquisasFonte.map(compactPesquisa),
  };
}
