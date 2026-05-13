import { AUDIT_THRESHOLDS } from "@/src/core/constants/audit.constants";
import { DEFAULT_SLA_DAYS } from "@/src/core/constants/pipefy.constants";
import { normalizeText } from "@/src/core/utils/normalize";
import {
  businessDaysBetweenDates,
  dateToDays,
  diffDaysBetween,
  parseDate,
} from "@/src/core/utils/dates";
import type { AuditData, HistoryAuditItem, LeadAreas, PhaseHistory } from "@/src/types/dashboard";

// Classifica uma fase do Roadmap em uma das três áreas operacionais.
// Usado para distribuir lead time por área em `buildAudit`.
function phaseArea(name: string) {
  const n = normalizeText(name);
  if (n.includes("pesquisa") || n.includes("copsoq") || n.includes("saude")) return "Saude" as const;
  if (
    n.includes("triagem") ||
    n.includes("agend") ||
    n.includes("visita") ||
    n.includes("relatorio") ||
    n.includes("aep") ||
    n.includes("aet") ||
    n.includes("pgr") ||
    n.includes("aprov")
  ) {
    return "Seguranca" as const;
  }
  return "Comercial" as const;
}

// Trilha de auditoria por fase exibida no modal de detalhes da jornada.
// Classifica cada fase com um nível de risco e calcula totais de lead time.
export function buildAudit(
  phasesHistory: PhaseHistory[],
  diaVisitaPlanejadaRaw?: string | null,
): AuditData {
  const sorted = [...phasesHistory]
    .filter((p) => p.firstTimeIn)
    .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime());
  const currentIndex = Math.max(sorted.length - 1, 0);
  const visitaDate = parseDate(diaVisitaPlanejadaRaw ?? null);
  const triagemStart =
    sorted.find((p) => normalizeText(p.phase?.name).includes("triagem"))?.firstTimeIn ?? sorted[0]?.firstTimeIn;
  const schedulePlanningDays =
    triagemStart && visitaDate ? diffDaysBetween(triagemStart, visitaDate.toISOString()) : null;
  const waitUntilVisitDays = visitaDate ? businessDaysBetweenDates(new Date(), visitaDate) : null;

  const items: HistoryAuditItem[] = sorted.map((item, idx) => {
    const current = idx === currentIndex;
    const nextFirstTimeIn = sorted[idx + 1]?.firstTimeIn ?? null;
    const byTimeline = current ? dateToDays(item.firstTimeIn) : diffDaysBetween(item.firstTimeIn, nextFirstTimeIn);
    let byDuration = !current && item.duration ? Math.floor(item.duration / 86400) : null;
    const name = item.phase?.name || "Fase sem nome";
    const normalized = normalizeText(name);
    const isAgendamento = normalized.includes("agend");

    if (current && isAgendamento && schedulePlanningDays !== null) {
      byDuration = schedulePlanningDays;
    }
    const days = Math.max(0, byTimeline ?? byDuration ?? 0);
    let risk: HistoryAuditItem["risk"] = "ok";
    let note = "Dentro do prazo";
    if (normalized.includes("triagem") && days > AUDIT_THRESHOLDS.triagemGargaloDias) {
      risk = "critical";
      note = "Gargalo identificado";
    } else if (isAgendamento && days > AUDIT_THRESHOLDS.agendamentoAlertaDias) {
      risk = "warning";
      note =
        waitUntilVisitDays && waitUntilVisitDays > 0
          ? `Visita agendada para daqui ${waitUntilVisitDays} dias`
          : "Aguardando cliente";
    } else if (current && days > DEFAULT_SLA_DAYS) {
      risk = "warning";
      note = "Atenção de SLA";
    }
    return { phaseName: name, days, isCurrent: current, risk, note, firstTimeIn: item.firstTimeIn };
  });

  const areas: LeadAreas = { Comercial: 0, Seguranca: 0, Saude: 0 };
  for (const item of items) {
    const area = phaseArea(item.phaseName);
    areas[area] += item.days;
  }

  const leadTimeByPhases = items.reduce((sum, i) => sum + i.days, 0);
  const arquivoStart = sorted.find((phase) => normalizeText(phase.phase?.name) === "arquivo")?.firstTimeIn ?? null;
  const totalDaysFromStart =
    sorted[0]?.firstTimeIn && arquivoStart
      ? (diffDaysBetween(sorted[0].firstTimeIn, arquivoStart) ?? leadTimeByPhases)
      : (dateToDays(sorted[0]?.firstTimeIn) ?? leadTimeByPhases);
  const leadTimeTotalDays = totalDaysFromStart;
  const hasHistoricalBottleneck = items.some((i) => i.days > AUDIT_THRESHOLDS.bottleneckGeralDias);
  const urgentTechnicalDelay = items.some(
    (i) =>
      i.isCurrent &&
      normalizeText(i.phaseName).includes("aguardando relatorio") &&
      i.days >= AUDIT_THRESHOLDS.aguardandoRelatorioAtrasoDias,
  );

  return {
    items,
    leadTimeTotalDays,
    totalDaysFromStart,
    schedulePlanningDays,
    waitUntilVisitDays,
    areas,
    hasHistoricalBottleneck,
    urgentTechnicalDelay,
  };
}
