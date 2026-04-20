import { isFilled, normalizeText } from "@/src/core/services/pipefy-row.service";
import type { DashboardRow } from "@/src/types/dashboard";

function avgNumbers(values: Array<number | null | undefined>) {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!valid.length) return null;
  return Math.round(valid.reduce((acc, value) => acc + value, 0) / valid.length);
}

export function calculateBigNumbers(rows: DashboardRow[]) {
  const rowsEmElaboracao = rows.filter(
    (row) =>
      (row.tipoDemanda === "AEP" || row.tipoDemanda === "AET") &&
      !row.operational.stepper.some((step) => step.key === "pgr" && step.status === "concluido"),
  );
  const pesquisasComStatus = rows.filter((row) => row.quorumAtingido !== null);
  const pesquisasSemQuorum = rows.filter((row) => row.quorumAtingido === false);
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

  const quorumAtingido = pesquisasComStatus.filter((row) => row.quorumAtingido === true).length;
  const quorumTotal = pesquisasComStatus.length;
  const quorumPercent = quorumTotal > 0 ? Math.round((quorumAtingido / quorumTotal) * 100) : 0;

  return {
    qtdAepOuAtsElaboracao: rowsEmElaboracao.length,
    qtdPesquisasSemQuorum: pesquisasSemQuorum.length,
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
  };
}

export type DashboardBigNumbers = ReturnType<typeof calculateBigNumbers>;
