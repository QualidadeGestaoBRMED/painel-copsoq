import { NR1_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import { diffBusinessDays } from "@/src/core/services/pesquisa-snapshot.service";
import type { DashboardRow, PesquisaSnapshotItem, PhaseHistory } from "@/src/types/dashboard";

// Tolerância para fases já concluídas do COPSOQ: só vira atraso histórico se a fase
// excedeu o SLA em pelo menos esse fator. Evita inflar o status por estouros menores
// (ex: 11d numa fase de SLA 10d) e pega só os casos retrospectivamente graves
// (ex: 69d numa fase de SLA 15d).
const HISTORICAL_OVERRUN_FACTOR = 1.5;

function slaForCopsoqPhase(phaseName: string | null | undefined): number | null {
  const norm = normalize(phaseName);
  if (norm.includes("pesquisa") || norm.includes("checklist")) return NR1_SLA_DAYS.copsoqResposta;
  if (norm.includes("avalia") || norm.includes("laudo")) return NR1_SLA_DAYS.elaboracao;
  return null;
}

type Overrun = { fase: string; dias: number; sla: number };

// Itera pelos pares (fase[i], fase[i+1]) ordenados por firstTimeIn e devolve as fases
// já CONCLUÍDAS cuja duração ultrapassou `slaResolver(nome) * HISTORICAL_OVERRUN_FACTOR`.
function findHistoricalOverruns(
  history: PhaseHistory[],
  slaResolver: (name: string | null | undefined) => number | null,
): Overrun[] {
  if (history.length < 2) return [];
  const sorted = [...history]
    .filter((p) => p.firstTimeIn)
    .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime());
  const overruns: Overrun[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const phase = sorted[i]!;
    const next = sorted[i + 1]!;
    const sla = slaResolver(phase.phase?.name);
    if (sla === null) continue;
    const dias = diffBusinessDays(phase.firstTimeIn, next.firstTimeIn);
    if (dias === null) continue;
    if (dias > sla * HISTORICAL_OVERRUN_FACTOR) {
      overruns.push({ fase: phase.phase?.name ?? "(fase)", dias, sla });
    }
  }
  return overruns;
}

function findHistoricalCopsoqOverruns(history: PhaseHistory[]) {
  return findHistoricalOverruns(history, slaForCopsoqPhase);
}

function findHistoricalRoadmapOverruns(history: PhaseHistory[]) {
  return findHistoricalOverruns(history, inferSlaFromFase);
}

function piorOverrun(overruns: Overrun[]): Overrun | null {
  if (overruns.length === 0) return null;
  return overruns.reduce((a, b) => (b.dias > a.dias ? b : a));
}

// Inferência de SLA da fase do Roadmap a partir de palavras-chave.
export function inferSlaFromFase(fase: string | null | undefined): number | null {
  if (!fase) return null;
  const norm = normalize(fase);
  if (norm.includes("agendamento") || norm.includes("visita")) return NR1_SLA_DAYS.visita;
  if (norm.includes("elaboracao")) return NR1_SLA_DAYS.elaboracao;
  if (norm.includes("apresenta")) return NR1_SLA_DAYS.apresentacao;
  if (norm.includes("pgr")) return NR1_SLA_DAYS.pgrElaboracao;
  if (norm.includes("aprovacao")) return NR1_SLA_DAYS.aprovacaoCliente;
  if (norm.includes("aguardando relat")) return NR1_SLA_DAYS.copsoqResposta;
  return null;
}

function normalize(value: string | null | undefined) {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export type JornadaStatus = {
  status: "Atrasado" | "Em dia";
  motivo: string;
};

type CopsoqState =
  | { kind: "ausente" }
  | { kind: "coleta"; faseAtual: string | null; tempoDias: number | null; item: PesquisaSnapshotItem }
  | { kind: "tecnica"; faseAtual: string | null; tempoDias: number | null; item: PesquisaSnapshotItem }
  | { kind: "finalizado"; item: PesquisaSnapshotItem };

function classifyCopsoq(item: PesquisaSnapshotItem | undefined): CopsoqState {
  if (!item) return { kind: "ausente" };
  const fase = normalize(item.faseAtual);
  if (!fase) return { kind: "ausente" };
  if (fase.includes("final") || fase.includes("arquivo")) return { kind: "finalizado", item };
  if (fase.includes("avalia") || fase.includes("laudo")) {
    return { kind: "tecnica", faseAtual: item.faseAtual, tempoDias: item.tempoNaFaseAtualDias, item };
  }
  if (fase.includes("pesquisa") || fase.includes("checklist")) {
    return { kind: "coleta", faseAtual: item.faseAtual, tempoDias: item.tempoNaFaseAtualDias, item };
  }
  return { kind: "ausente" };
}

function findCopsoqForRow(row: DashboardRow, items: PesquisaSnapshotItem[]) {
  if (items.length === 0) return undefined;
  const ids = new Set(row.relatedCopsoqCardIds ?? []);
  // 1ª via: COPSOQ explicitamente relacionado via relatedCopsoqCardIds.
  if (ids.size > 0) {
    const found = items.find((item) => ids.has(item.id));
    if (found) return found;
  }
  // 2ª via: COPSOQ cujo parent é o card de execução desta row.
  // Não usamos rootCardId para filhos reais: em pacote AEP/AET/RDT, o snapshot
  // também guarda o root como parent da pesquisa, e isso faria RDT "herdar"
  // COPSOQ de AEP/AET.
  const byExecution = items.find(
    (item) => item.linkedParentId === row.executionCardId || item.parentIds.includes(row.executionCardId),
  );
  if (byExecution) return byExecution;

  if (row.executionCardId === row.rootCardId) {
    return items.find((item) => item.linkedParentId === row.rootCardId || item.parentIds.includes(row.rootCardId));
  }

  return undefined;
}

// Status binário de uma jornada (todas as rows de mesmo rootCardId).
//
// O ciclo NR-01 alterna entre Roadmap e COPSOQ: o card do Roadmap "para" em uma fase
// enquanto o COPSOQ associado executa. Avaliar atraso apenas pelo aging da fase Roadmap
// daria falsos positivos. A regra abaixo:
//
//  1. AEP atrasado (prazo do relatório vencido sem laudo) → sempre Atrasado.
//  2. Há COPSOQ vinculado:
//      - em fase técnica (Avaliação/Laudo): o Roadmap "preso" é processual.
//        Atrasado só se o tempo na fase técnica do COPSOQ > SLA elaboração (15d).
//      - em coleta (Em Pesquisa/Checklist): atrasado se tempo na coleta > SLA copsoqResposta (10d).
//      - finalizado: o ciclo está esperando o avanço do Roadmap. Avalia o aging da fase Roadmap.
//  3. Sem COPSOQ vinculado: avalia direto o aging na fase do Roadmap vs SLA inferido.
//
// Quando há filhos reais (executionCardId != rootCardId), só os filhos são avaliados —
// o pai sozinho parado nunca é o motivo do atraso da jornada.
export function computeJornadaStatus(
  jornadaRows: DashboardRow[],
  pesquisaItems: PesquisaSnapshotItem[] = [],
): JornadaStatus {
  if (jornadaRows.length === 0) {
    return { status: "Em dia", motivo: "Sem dados na jornada." };
  }

  const rootId = jornadaRows[0]!.rootCardId;
  const filhosReais = jornadaRows.filter(
    (r) => r.executionCardId && r.executionCardId !== rootId,
  );
  const consideradas = filhosReais.length > 0 ? filhosReais : jornadaRows;

  const motivos: string[] = [];

  for (const row of consideradas) {
    if (row.aepAtrasado) {
      motivos.push(`${row.tipoDemanda}: prazo do relatório vencido sem laudo`);
      continue;
    }

    // 1) Atrasos HISTÓRICOS no Roadmap (fases já concluídas que estouraram >1.5× SLA).
    //    Ex: "Apresentação" do RDT durou 63d (SLA 16d).
    const roadmapHist = piorOverrun(findHistoricalRoadmapOverruns(row.phasesHistory));
    if (roadmapHist) {
      motivos.push(
        `${row.tipoDemanda}: Roadmap ficou ${roadmapHist.dias}d em "${roadmapHist.fase}" (SLA ${roadmapHist.sla}d)`,
      );
      continue;
    }

    const copsoq = classifyCopsoq(findCopsoqForRow(row, pesquisaItems));

    // 2) Atrasos HISTÓRICOS no COPSOQ (mesma regra de 1.5×). Ex: 69d em Avaliação.
    if (copsoq.kind !== "ausente") {
      const copsoqHist = piorOverrun(findHistoricalCopsoqOverruns(copsoq.item.phasesHistory));
      if (copsoqHist) {
        motivos.push(
          `${row.tipoDemanda}: COPSOQ ficou ${copsoqHist.dias}d em "${copsoqHist.fase}" (SLA ${copsoqHist.sla}d)`,
        );
        continue;
      }
    }

    if (copsoq.kind === "tecnica") {
      // Ciclo avançou: Roadmap parado é processual. Atraso vem do tempo na fase técnica.
      if (copsoq.tempoDias !== null && copsoq.tempoDias > NR1_SLA_DAYS.elaboracao) {
        motivos.push(
          `${row.tipoDemanda}: COPSOQ em "${copsoq.faseAtual}" há ${copsoq.tempoDias}d (SLA ${NR1_SLA_DAYS.elaboracao}d)`,
        );
      }
      continue;
    }

    if (copsoq.kind === "coleta") {
      if (copsoq.tempoDias !== null && copsoq.tempoDias > NR1_SLA_DAYS.copsoqResposta) {
        motivos.push(
          `${row.tipoDemanda}: COPSOQ em coleta há ${copsoq.tempoDias}d (SLA ${NR1_SLA_DAYS.copsoqResposta}d)`,
        );
      }
      continue;
    }

    // Sem COPSOQ ativo (ausente ou já finalizado): atraso decorre da fase Roadmap.
    const sla = inferSlaFromFase(row.faseAtual);
    if (sla !== null && row.agingDias !== null && row.agingDias > sla) {
      motivos.push(
        `${row.tipoDemanda}: ${row.agingDias}d em "${row.faseAtual}" (SLA ${sla}d)`,
      );
    }
  }

  if (motivos.length > 0) {
    return { status: "Atrasado", motivo: motivos.join(" · ") };
  }
  return {
    status: "Em dia",
    motivo:
      filhosReais.length > 0
        ? "Todas as execuções da jornada estão dentro do SLA."
        : "Jornada dentro do SLA.",
  };
}
