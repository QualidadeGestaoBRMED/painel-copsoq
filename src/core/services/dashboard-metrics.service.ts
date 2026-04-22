import { isFilled, normalizeText } from "@/src/core/services/pipefy-row.service";
import type { DashboardRow } from "@/src/types/dashboard";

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

export function calculateBigNumbers(
  rows: DashboardRow[],
  pesquisaSnapshot?: { total: number; porTipo: { AEP: number; AET: number; PSICOSSOCIAL: number } } | null,
) {
  const rowsEmElaboracao = rows.filter(
    (row) =>
      (row.tipoDemanda === "AEP" || row.tipoDemanda === "AET") &&
      !row.operational.stepper.some((step) => step.key === "pgr" && step.status === "concluido"),
  );
  const pesquisasAtivas = rows.filter((row) => {
    const statusFilho = normalizeText(row.statusCopsoq);
    if (statusFilho.includes("em pesquisa") || statusFilho.includes("checklist")) return true;

    // Fallback conservador: quando não vem fase do filho, usa a fase atual do card.
    const statusCard = normalizeText(row.faseAtual);
    return statusCard.includes("em pesquisa") || statusCard.includes("checklist");
  });
  const pesquisasAtivasPorTipo = {
    AEP: pesquisasAtivas.filter((row) => row.tipoDemanda === "AEP").length,
    AET: pesquisasAtivas.filter((row) => row.tipoDemanda === "AET").length,
    "PSICOSSOCIAL": pesquisasAtivas.filter((row) => row.tipoDemanda === "MAPEAMENTO PSIC.").length,
  };
  const cardsAguardandoVisita = rows.filter((row) => {
    const fase = normalizeText(row.faseAtual);
    return (fase.includes("agend") || fase.includes("visita")) && !isFilled(row.visitaTecnica);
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

  const volumeTipoDemanda = {
    AEP: rows.filter((row) => row.tipoDemanda === "AEP").length,
    AET: rows.filter((row) => row.tipoDemanda === "AET").length,
    RDT: rows.filter((row) => row.tipoDemanda === "RDT").length,
    "MAPEAMENTO PSIC.": rows.filter((row) => row.tipoDemanda === "MAPEAMENTO PSIC.").length,
    OUTROS: rows.filter((row) => row.tipoDemanda === "OUTROS").length,
  };

  const quorumAtingido = pesquisasAtivas.filter((row) => row.quorumAtingido === true).length;
  const quorumTotal = pesquisasAtivas.length;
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

  return {
    qtdAepOuAtsElaboracao: rowsEmElaboracao.length,
    qtdPesquisasAtivas: pesquisaSnapshot?.total ?? pesquisasAtivas.length,
    pesquisasAtivasPorTipo: pesquisaSnapshot?.porTipo ?? pesquisasAtivasPorTipo,
    qtdAguardandoVisita: cardsAguardandoVisita.length,
    tmElaboracaoLaudo: avgNumbers(rows.map((row) => row.tmElaboracaoLaudoDias)),
    tmElaboracaoAetAep: avgNumbers(rows.map((row) => row.tmElaboracaoAetAepDias)),
    tmElaboracaoRelatorioVisita: avgNumbers(rows.map((row) => row.tmElaboracaoRelatorioVisitaDias)),
    cicloVidaAep: avgNumbers(rows.map((row) => row.cicloAepFinalizadoDias)),
    cicloVidaAet: avgNumbers(rows.map((row) => row.cicloAetFinalizadoDias)),
    quorumAtingido,
    quorumTotal,
    quorumPercent,
    volumeTipoAnalise,
    volumeTipoDemanda,
    fluxoMensal,
  };
}

export type DashboardBigNumbers = ReturnType<typeof calculateBigNumbers>;
