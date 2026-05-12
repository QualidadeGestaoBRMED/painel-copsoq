import {
  COPSOQ_PIPE_ID,
  DEFAULT_GESTOR_CONTA,
  DEFAULT_SLA_DAYS,
  FIELD_IDS,
  NR1_SLA_DAYS,
} from "@/src/core/constants/pipefy.constants";
import {
  resolveDemandTypeFromExecutionCard,
  resolveServicePlanFromRootCard,
} from "@/src/core/services/demand-classification.service";
import type {
  AuditData,
  CardDetails,
  CardNode,
  DashboardRow,
  HistoryAuditItem,
  LeadAreas,
  PhaseHistory,
  Primitive,
  StepColor,
  StepStatus,
  StepperStage,
} from "@/src/types/dashboard";

type FieldEntry = { id: string; label: string; value: Primitive };
type LinkedCopsoqCard = {
  id?: string;
  current_phase?: { name: string | null } | null;
  fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>;
};

function relationCards<T>(relations: { cards?: T[] } | Array<{ cards?: T[] }> | null | undefined): T[] {
  if (!relations) return [];
  return (Array.isArray(relations) ? relations : [relations]).flatMap((relation) => relation.cards ?? []);
}

export type DashboardRowBuildContext = {
  rootCard?: CardNode | null;
  rootDetails?: CardDetails | null;
  linkedCopsoqCards?: LinkedCopsoqCard[];
  relationSource?: DashboardRow["relationSource"];
};

function isDashboardRowBuildContext(value: DashboardRowBuildContext | LinkedCopsoqCard | null | undefined): value is DashboardRowBuildContext {
  return Boolean(
    value &&
      typeof value === "object" &&
      ("rootCard" in value || "rootDetails" in value || "linkedCopsoqCards" in value || "relationSource" in value),
  );
}

export function normalize(value: Primitive | undefined) {
  return String(value ?? "").trim().toUpperCase();
}

export function normalizeText(value: Primitive | string | undefined) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isFilled(value: Primitive | string | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isBusinessDay(date: Date) {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

function businessDaysBetweenDates(start: Date, end: Date) {
  const startDay = startOfDay(start);
  const endDay = startOfDay(end);
  if (endDay.getTime() <= startDay.getTime()) return 0;

  let days = 0;
  const cursor = new Date(startDay);
  cursor.setDate(cursor.getDate() + 1);
  while (cursor.getTime() <= endDay.getTime()) {
    if (isBusinessDay(cursor)) days += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function dateToDays(dateValue: string | null | undefined) {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return businessDaysBetweenDates(parsed, new Date());
}

export function diffDaysBetween(startValue: string | null | undefined, endValue: string | null | undefined) {
  if (!startValue || !endValue) return null;
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return businessDaysBetweenDates(start, end);
}

function parseFieldEntries(
  fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>,
): FieldEntry[] {
  return fields
    .filter((item) => item?.field?.id)
    .map((item) => ({
      id: item.field.id,
      label: String(item.field.label ?? ""),
      value: item.report_value,
    }));
}

function parseFields(fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>) {
  const out: Record<string, Primitive> = {};
  fields.forEach((item) => {
    if (item?.field?.id) out[item.field.id] = item.report_value;
  });
  return out;
}

export function extractGroupName(raw: string | null, companyTitle: string | null): string | null {
  const clean = (value: string | null | undefined) => {
    const v = String(value ?? "").trim();
    return v.length > 0 ? v : null;
  };

  const fromParen = (value: string | null | undefined) => {
    const match = String(value ?? "").match(/\(([^()]+)\)\s*$/);
    return clean(match?.[1] ?? null);
  };
  const fromAnyParen = (value: string | null | undefined) => {
    const match = String(value ?? "").match(/\(([^()]+)\)/);
    return clean(match?.[1] ?? null);
  };

  const rawClean = clean(raw);
  if (rawClean) {
    try {
      const parsed = JSON.parse(rawClean) as Record<string, unknown>;
      const jsonGroup = clean(String(parsed.group_name ?? parsed.group ?? ""));
      if (jsonGroup) return jsonGroup;
    } catch {
      // noop: value is not JSON
    }

    const kvMatch = rawClean.match(/group_name\s*[:=]\s*["']?([^\n,"'}\]]+)/i);
    if (kvMatch?.[1]) return clean(kvMatch[1]) ?? null;

    const rawParen = fromParen(rawClean);
    if (rawParen) return rawParen;
    const anyParen = fromAnyParen(rawClean);
    if (anyParen) return anyParen;
    return rawClean;
  }

  return fromParen(companyTitle) ?? fromAnyParen(companyTitle);
}

function extractCompanyName(raw: string | null, fallbackTitle: string | null): string {
  const clean = (value: unknown) => {
    const v = String(value ?? "").trim();
    return v.length > 0 ? v : null;
  };
  const dedupeRepeatedGroupSuffix = (value: string) =>
    value.replace(/\s+\(([^()]+)\)\s+\(\1\)\s*$/i, " ($1)").trim();

  const fromParsed = (value: unknown): string | null => {
    if (!value || typeof value !== "object") return null;
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = fromParsed(item);
        if (found) return found;
      }
      return null;
    }

    const record = value as Record<string, unknown>;
    const direct =
      clean(record.empresa_name) ??
      clean(record.company_name) ??
      clean(record.nome_fantasia) ??
      clean(record.razao_social) ??
      clean(record.title) ??
      clean(record.name);
    if (direct) return direct;

    for (const nested of Object.values(record)) {
      const found = fromParsed(nested);
      if (found) return found;
    }
    return null;
  };

  const rawClean = clean(raw);
  if (rawClean) {
    try {
      const parsed = JSON.parse(rawClean);
      const found = fromParsed(parsed);
      if (found) return found;
    } catch {
      // noop: value is not JSON
    }

    const kvMatch = rawClean.match(/(?:empresa_name|company_name|nome_fantasia|razao_social)\s*[:=]\s*["']?([^\n,"'}\]]+)/i);
    if (kvMatch?.[1]) return clean(kvMatch[1]) ?? (fallbackTitle ?? "-");

    const titleMatch = rawClean.match(/\b(?:title|name)\s*[:=]\s*["']?([^\n,"'}\]]+)/i);
    if (titleMatch?.[1]) return clean(titleMatch[1]) ?? (fallbackTitle ?? "-");

    return dedupeRepeatedGroupSuffix(rawClean);
  }

  return dedupeRepeatedGroupSuffix(clean(fallbackTitle) ?? "-");
}

function pickField(map: Record<string, Primitive>, possibleIds: readonly string[]) {
  for (const id of possibleIds) {
    const value = map[id];
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value);
  }
  return null;
}

function resolveField(entries: FieldEntry[], possibleIds: readonly string[], labelHints: string[] = []) {
  for (const id of possibleIds) {
    const found = entries.find((entry) => entry.id === id && isFilled(entry.value));
    if (found) {
      return {
        value: String(found.value),
        fieldId: found.id,
        fieldLabel: found.label || undefined,
        source: "field-id",
      };
    }
  }

  if (labelHints.length > 0) {
    for (const entry of entries) {
      const normalized = normalizeText(entry.label);
      if (!normalized || !isFilled(entry.value)) continue;
      if (labelHints.some((hint) => normalized.includes(normalizeText(hint)))) {
        return {
          value: String(entry.value),
          fieldId: entry.id,
          fieldLabel: entry.label || undefined,
          source: "field-label",
        };
      }
    }
  }

  return null;
}

export function toBoolLike(value: string | null) {
  if (!value) return null;
  const clean = normalizeText(value);
  if (["nao", "false", "pendente", "no", "nao atingido"].some((k) => clean.includes(k))) return false;
  if (["sim", "true", "atingido", "ok", "yes"].some((k) => clean.includes(k))) return true;
  return null;
}

export function parseDate(value: string | null) {
  if (!value) return null;
  const raw = value.trim();
  const dt = new Date(raw);
  if (!Number.isNaN(dt.getTime())) return dt;

  const lower = normalizeText(raw);
  const monthMap: Record<string, string> = {
    janeiro: "01",
    fevereiro: "02",
    marco: "03",
    abril: "04",
    maio: "05",
    junho: "06",
    julho: "07",
    agosto: "08",
    setembro: "09",
    outubro: "10",
    novembro: "11",
    dezembro: "12",
  };
  const monthMatch = lower.match(/(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})(?:,\s*(\d{1,2}):(\d{2}))?/);
  if (monthMatch) {
    const [, d, monthName, y, h = "00", m = "00"] = monthMatch;
    const mm = monthMap[monthName];
    if (mm) {
      const isoLike = `${y}-${mm}-${d.padStart(2, "0")}T${h.padStart(2, "0")}:${m}:00`;
      const parsed = new Date(isoLike);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }

  const parts = value.split("/");
  if (parts.length === 3) {
    const [dd, mm, yyyy] = parts;
    const converted = new Date(`${yyyy}-${mm}-${dd}T00:00:00`);
    if (!Number.isNaN(converted.getTime())) return converted;
  }
  return null;
}

export function formatDate(value: string | null) {
  if (!value) return "-";
  const parsed = parseDate(value);
  if (!parsed) return value;
  return parsed.toLocaleDateString("pt-BR");
}

export function formatDays(value: number | null) {
  if (value === null) return "-";
  return `${value} dia${value === 1 ? " útil" : "s úteis"}`;
}

function calcCurrentPhase(phasesHistory: PhaseHistory[]) {
  const sorted = [...phasesHistory]
    .filter((p) => p.firstTimeIn)
    .sort((a, b) => new Date(b.firstTimeIn ?? "").getTime() - new Date(a.firstTimeIn ?? "").getTime());
  const current = sorted[0];
  return {
    faseAtual: current?.phase?.name ?? null,
    agingDias: dateToDays(current?.firstTimeIn),
  };
}

function firstPhaseEntry(phasesHistory: PhaseHistory[], matcher: (normalizedPhaseName: string) => boolean) {
  const found = phasesHistory
    .filter((p) => p.firstTimeIn)
    .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime())
    .find((p) => matcher(normalizeText(p.phase?.name)));
  return found?.firstTimeIn ?? null;
}

function inferCurrentStepIndex({
  faseAtual,
  relatorioAepDone,
  pgrDone,
}: {
  faseAtual: string | null;
  relatorioAepDone: boolean;
  pgrDone: boolean;
}) {
  if (pgrDone) return 4;
  if (relatorioAepDone) return 3;
  const fase = normalizeText(faseAtual);
  if (fase.includes("aprov")) return 4;
  if (fase.includes("relatorio") || fase.includes("laudo") || fase.includes("aep")) return 3;
  if (fase.includes("pesquisa") || fase.includes("copsoq")) return 2;
  if (fase.includes("agenda") || fase.includes("visita")) return 1;
  if (fase.includes("triagem") || fase.includes("analise")) return 0;
  return 0;
}

function buildStepper({
  currentStep,
  agingDias,
  kickoffDone,
  visitaDone,
  pesquisaDone,
  laudoDone,
  pgrDone,
}: {
  currentStep: number;
  agingDias: number | null;
  kickoffDone: boolean;
  visitaDone: boolean;
  pesquisaDone: boolean;
  laudoDone: boolean;
  pgrDone: boolean;
}): StepperStage[] {
  const steps: Array<{ key: StepperStage["key"]; label: string; done: boolean }> = [
    { key: "kickoff", label: "Kick-off", done: kickoffDone },
    { key: "visita", label: "Visita", done: visitaDone },
    { key: "pesquisa", label: "Pesquisa", done: pesquisaDone },
    { key: "laudo", label: "Laudo", done: laudoDone },
    { key: "pgr", label: "PGR", done: pgrDone },
  ];
  return steps.map((step, idx) => {
    if (step.done) return { ...step, semaforo: "verde", status: "concluido" as StepStatus };
    if (idx === currentStep) {
      if ((agingDias ?? 0) > DEFAULT_SLA_DAYS) {
        return { ...step, semaforo: "vermelho", status: "gargalo" as StepStatus };
      }
      return { ...step, semaforo: "amarelo", status: "em_andamento" as StepStatus };
    }
    return { ...step, semaforo: "cinza", status: "pendente" as StepStatus };
  });
}

function classifyHealth({
  faseAtual,
  agingDias,
  visitaDone,
  visitaObrigatoria,
  quorumAtingido,
  relatorioAepDone,
}: {
  faseAtual: string | null;
  agingDias: number | null;
  visitaDone: boolean;
  visitaObrigatoria: boolean;
  quorumAtingido: boolean | null;
  relatorioAepDone: boolean;
}) {
  const fase = normalizeText(faseAtual);
  if (fase.includes("agendamento") && visitaObrigatoria && !visitaDone) {
    return { statusSaude: "Aguardando Agendamento" as const, situacao: "TRAVADO" as const };
  }
  if (fase.includes("aguardando relatorio") && quorumAtingido === false && !relatorioAepDone) {
    return { statusSaude: "Gargalo de Pesquisa" as const, situacao: "TRAVADO" as const };
  }
  if (fase.includes("aprovacao") && (agingDias ?? 0) > NR1_SLA_DAYS.aprovacaoCliente) {
    return { statusSaude: "Aguardando Aprovação Cliente" as const, situacao: "TRAVADO" as const };
  }
  return { statusSaude: "No Prazo" as const, situacao: "SAUDAVEL" as const };
}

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

export function buildAudit(phasesHistory: PhaseHistory[], diaVisitaPlanejadaRaw?: string | null): AuditData {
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
    if (normalized.includes("triagem") && days > 5) {
      risk = "critical";
      note = "Gargalo identificado";
    } else if (isAgendamento && days > 3) {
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
      ? diffDaysBetween(sorted[0].firstTimeIn, arquivoStart) ?? leadTimeByPhases
      : dateToDays(sorted[0]?.firstTimeIn) ?? leadTimeByPhases;
  const leadTimeTotalDays = totalDaysFromStart;
  const hasHistoricalBottleneck = items.some((i) => i.days > 10);
  const urgentTechnicalDelay = items.some(
    (i) => i.isCurrent && normalizeText(i.phaseName).includes("aguardando relatorio") && i.days >= 7,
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

export function buildDashboardRow(
  card: CardNode,
  details: CardDetails | null,
  contextOrLinkedCopsoqCard?: DashboardRowBuildContext | LinkedCopsoqCard | null,
): DashboardRow {
  const context = isDashboardRowBuildContext(contextOrLinkedCopsoqCard) ? contextOrLinkedCopsoqCard : null;
  const legacyLinkedCopsoqCard: LinkedCopsoqCard | null = isDashboardRowBuildContext(contextOrLinkedCopsoqCard)
    ? null
    : contextOrLinkedCopsoqCard ?? null;
  const rootCard = context?.rootCard ?? card;
  const rootDetails = context?.rootDetails ?? null;
  const executionRawFields = (details?.fields?.length ? details.fields : card.fields) ?? [];
  const rootRawFields = (rootDetails?.fields?.length ? rootDetails.fields : rootCard.fields) ?? [];
  const parentRawFields = [...executionRawFields, ...rootRawFields];
  const rootMap = parseFields(rootRawFields);
  const parentEntries = parseFieldEntries(parentRawFields);
  const parentMap = parseFields([...rootRawFields, ...executionRawFields]);
  const childCards = relationCards(details?.child_relations);
  const copsoqCard =
    context?.linkedCopsoqCards?.[0] ??
    childCards.find((c) => String(c?.pipe?.id ?? "") === COPSOQ_PIPE_ID) ??
    legacyLinkedCopsoqCard ??
    childCards.find((c) => {
      const childMap = parseFields(c?.fields ?? []);
      const hasQuorumField = Object.keys(childMap).some((id) => (FIELD_IDS.quorum as readonly string[]).includes(id));
      const phaseName = normalizeText(c?.current_phase?.name);
      return (
        hasQuorumField ||
        phaseName.includes("copsoq") ||
        phaseName.includes("pesquisa") ||
        phaseName.includes("checklist") ||
        phaseName.includes("quorum")
      );
    });
  const copsoqEntries = parseFieldEntries(copsoqCard?.fields ?? []);
  const copsoqMap = parseFields(copsoqCard?.fields ?? []);

  const { faseAtual, agingDias } = calcCurrentPhase(details?.phases_history ?? []);

  const tier = pickField(rootMap, FIELD_IDS.tier) ?? pickField(parentMap, FIELD_IDS.tier);
  const squad = pickField(rootMap, FIELD_IDS.squad) ?? pickField(parentMap, FIELD_IDS.squad);
  const grupoEmpresaResolved = resolveField(parentEntries, FIELD_IDS.grupoEmpresa, [
    "grupo economico conforme br net",
    "grupo econômico conforme br net",
    "grupo economico",
    "grupo econômico",
  ]);
  const empresaBrNetResolved = resolveField(parentEntries, FIELD_IDS.empresaBrNet, [
    "new informar a empresa br net",
    "informar a empresa br net",
    "nome da empresa conforme br net",
  ]);
  const grupoEmpresaRaw = grupoEmpresaResolved?.value ?? pickField(rootMap, FIELD_IDS.grupoEmpresa) ?? pickField(parentMap, FIELD_IDS.grupoEmpresa);
  const empresaRaw = empresaBrNetResolved?.value ?? pickField(rootMap, FIELD_IDS.empresaBrNet) ?? pickField(parentMap, FIELD_IDS.empresaBrNet);
  const fallbackTitle = rootDetails?.title || rootCard.title || details?.title || card.title;
  const empresa = extractCompanyName(empresaRaw, fallbackTitle);
  const grupoEmpresa = extractGroupName(grupoEmpresaRaw, fallbackTitle);
  const etiqueta = pickField(parentMap, FIELD_IDS.etiqueta);
  const entregaPrevistaAep = pickField(parentMap, FIELD_IDS.prazoAep);
  const quadroAtivosNr1 = pickField(parentMap, FIELD_IDS.quadroAtivosNr1);
  const dataSolicitacaoResolved = resolveField(parentEntries, FIELD_IDS.dataSolicitacao, [
    "data e hora de solicitacao",
    "data da solicitacao",
  ]);
  const diaVisitaPlanejadaResolved = resolveField(parentEntries, FIELD_IDS.diaVisitaPlanejada, [
    "data da visita",
    "dia da visita",
    "visita planejada",
  ]);
  const visitaTecnicaResolved = resolveField(parentEntries, FIELD_IDS.visitaTecnica, [
    "realizacao da visita",
    "data realizada da visita",
  ]);
  const visitaObrigatoriaResolved = resolveField(parentEntries, FIELD_IDS.visitaObrigatoria, [
    "visita externa",
    "visita ao cliente",
  ]);
  const laudoFinalResolved = resolveField(parentEntries, FIELD_IDS.laudoFinal, [
    "relatorio elaborado",
    "relatório elaborado",
    "laudo",
  ]);
  const dataApresentacaoResolved = resolveField(parentEntries, FIELD_IDS.apresentacao, ["data da apresentacao"]);
  const responsavelElaboracaoResolved = resolveField(parentEntries, FIELD_IDS.responsavelElaboracao, [
    "responsavel pela elaboracao",
    "responsavel pela execucao",
    "responsavel pelo controle de qualidade",
    "responsavel tecnico",
  ]);
  const gestorContaResolved = resolveField(parentEntries, FIELD_IDS.gestorConta, [
    "gestor da conta",
    "gestor do cliente",
    "account manager",
  ]);
  const tipoAnaliseResolved = resolveField(parentEntries, FIELD_IDS.tipoAnalise, ["tipo de analise", "tipo de análise"]);
  const tipoDemandaResolved = resolveField(parentEntries, FIELD_IDS.tipoDemanda, [
    "tipo de tipo",
    "tipo de demanda",
    "tipo documento",
  ]);

  const dataSolicitacao = dataSolicitacaoResolved?.value ?? null;
  const diaVisitaPlanejada = diaVisitaPlanejadaResolved?.value ?? null;
  const visitaTecnica = visitaTecnicaResolved?.value ?? null;
  const responsavelElaboracao = responsavelElaboracaoResolved?.value ?? null;
  const gestorContaFromField = gestorContaResolved?.value ?? null;
  const pgrAprovado = pickField(parentMap, FIELD_IDS.pgrAprovado);
  const ativosAdm = pickField(parentMap, FIELD_IDS.ativosAdm);
  const ativosOp = pickField(parentMap, FIELD_IDS.ativosOp);
  const tipoAnalise = tipoAnaliseResolved?.value ?? null;

  const tipoSource = [
    tipoDemandaResolved?.value,
    pickField(parentMap, ["servi_o_solicitado_aet_aep"]),
    pickField(parentMap, ["servi_o_solicitado_rdt"]),
    pickField(parentMap, ["servi_o_solicitado_mapeamento_psicossocial_nr1"]),
    pickField(parentMap, ["servi_o_solicitado_pgr"]),
    pickField(parentMap, ["etiqueta_de_servi_o"]),
    pickField(parentMap, ["etiqueta_de_checklist"]),
    etiqueta,
    details?.title,
    card.title,
  ]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(" | ");
  const inferredTipo = resolveDemandTypeFromExecutionCard({
    title: details?.title || card.title,
    fields: executionRawFields,
  });
  const tipoDemanda: DashboardRow["tipoDemanda"] = inferredTipo === "PGR" ? "OUTROS" : inferredTipo;
  const servicePlan = resolveServicePlanFromRootCard({
    title: rootDetails?.title || rootCard.title || details?.title || card.title,
    fields: rootRawFields.length > 0 ? rootRawFields : executionRawFields,
  });

  const relatorioAep = pickField(parentMap, FIELD_IDS.relatorioAep);
  const laudoFinal = laudoFinalResolved?.value ?? relatorioAep;
  const dataApresentacao = dataApresentacaoResolved?.value ?? null;

  const quorumResolved = resolveField(copsoqEntries, FIELD_IDS.quorum, ["quorum"]);
  const quorumRaw =
    quorumResolved?.value ?? pickField(copsoqMap, FIELD_IDS.quorum) ?? pickField(parentMap, FIELD_IDS.quorum);
  const quorumAtingido = toBoolLike(quorumRaw);
  const statusCopsoq = copsoqCard?.current_phase?.name ?? (quorumRaw ? "Pesquisa (campo no card pai)" : null);
  const faseAtualNormalizada = normalizeText(faseAtual);
  const faseAtualEhAgendamento = faseAtualNormalizada.includes("agend");
  const faseAtualEhElaboracao = faseAtualNormalizada.includes("elaboracao");
  const faseAtualEhApresentacao = faseAtualNormalizada.includes("apresentacao");
  const faseAtualEhPgr = faseAtualNormalizada.includes("pgr");
  const visitaObrigatoriaCampo = toBoolLike(visitaObrigatoriaResolved?.value ?? null);
  const visitaObrigatoriaFallback =
    visitaObrigatoriaCampo !== false && (tipoDemanda === "AEP" || tipoDemanda === "AET") && faseAtualEhAgendamento;
  const visitaObrigatoria = visitaObrigatoriaCampo === true || visitaObrigatoriaFallback;
  const visitaObrigatoriaFonte: DashboardRow["visitaObrigatoriaFonte"] =
    visitaObrigatoriaCampo === true
      ? "campo"
      : visitaObrigatoriaFallback
        ? "fallback-aep-aet-agendamento"
        : "nao-aplicavel";
  const copsoqPendente =
    ["em pesquisa", "checklist"].some((phaseName) => normalizeText(statusCopsoq).includes(phaseName)) ||
    quorumAtingido === false;

  const dueDate = parseDate(entregaPrevistaAep);
  const aepAtrasado = Boolean(dueDate) && !isFilled(laudoFinal) && (dueDate?.getTime() ?? 0) < Date.now();

  const kickoffDone = isFilled(dataSolicitacao);
  const visitaRealizadaPorRelatorio = isFilled(relatorioAep);
  const visitaDone = isFilled(visitaTecnica) || visitaRealizadaPorRelatorio;
  const pesquisaDone = quorumAtingido === true;
  const laudoDone = isFilled(laudoFinal);
  const pgrDone = isFilled(pgrAprovado);
  const emElaboracaoAetAep = (tipoDemanda === "AEP" || tipoDemanda === "AET") && faseAtualEhElaboracao;
  const slaAtualLimiteDias =
    visitaObrigatoria && !visitaDone
      ? NR1_SLA_DAYS.visita
      : emElaboracaoAetAep && !laudoDone
          ? NR1_SLA_DAYS.elaboracao
          : faseAtualEhApresentacao && !isFilled(dataApresentacao)
            ? NR1_SLA_DAYS.apresentacao
            : faseAtualEhPgr && !pgrDone
              ? NR1_SLA_DAYS.pgrElaboracao
              : null;
  const slaAtualDias = slaAtualLimiteDias !== null ? agingDias : null;

  const etapaAtualIndex = inferCurrentStepIndex({
    faseAtual,
    relatorioAepDone: laudoDone,
    pgrDone,
  });

  const stepper = buildStepper({
    currentStep: etapaAtualIndex,
    agingDias,
    kickoffDone,
    visitaDone,
    pesquisaDone,
    laudoDone,
    pgrDone,
  });

  const health = classifyHealth({
    faseAtual,
    agingDias,
    visitaDone,
    visitaObrigatoria,
    quorumAtingido,
    relatorioAepDone: laudoDone,
  });

  const triagemStart = firstPhaseEntry(details?.phases_history ?? [], (name) => name.includes("triagem"));
  const agendamentoStart = firstPhaseEntry(details?.phases_history ?? [], (name) => name.includes("agend"));
  const firstAfterAgendamento =
    (details?.phases_history ?? [])
      .filter((p) => p.firstTimeIn)
      .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime())
      .find((p) => {
        const ts = new Date(p.firstTimeIn ?? "").getTime();
        const agTs = agendamentoStart ? new Date(agendamentoStart).getTime() : Number.NaN;
        return !Number.isNaN(agTs) && ts > agTs;
      })?.firstTimeIn ?? null;
  const primeiroMovimento = (details?.phases_history ?? [])
    .filter((p) => p.firstTimeIn)
    .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime())[0]
    ?.firstTimeIn;

  const plannedVisitDate = parseDate(diaVisitaPlanejada);
  const actualVisitDate = parseDate(visitaTecnica);
  const tempoParaAgendarVisitaDias = triagemStart
    ? plannedVisitDate
      ? diffDaysBetween(triagemStart, plannedVisitDate.toISOString())
      : agendamentoStart
        ? diffDaysBetween(triagemStart, agendamentoStart)
        : null
    : null;
  const tempoEntreAgendamentoEVisitaDias =
    plannedVisitDate && actualVisitDate
      ? diffDaysBetween(plannedVisitDate.toISOString(), actualVisitDate.toISOString())
      : agendamentoStart && actualVisitDate
        ? diffDaysBetween(agendamentoStart, actualVisitDate.toISOString())
        : agendamentoStart && firstAfterAgendamento
          ? diffDaysBetween(agendamentoStart, firstAfterAgendamento)
          : null;
  const kickoffStart = parseDate(dataSolicitacao);
  const tempoKickoffDias =
    kickoffStart && primeiroMovimento ? diffDaysBetween(kickoffStart.toISOString(), primeiroMovimento) : null;

  const audit = buildAudit(details?.phases_history ?? [], diaVisitaPlanejada);
  const agingAjustado =
    faseAtualEhAgendamento && audit.schedulePlanningDays !== null ? audit.schedulePlanningDays : agingDias;

  const sortedPhases = [...(details?.phases_history ?? [])]
    .filter((phase) => phase.firstTimeIn)
    .sort((a, b) => new Date(a.firstTimeIn ?? "").getTime() - new Date(b.firstTimeIn ?? "").getTime());
  const elaboracaoStart = firstPhaseEntry(details?.phases_history ?? [], (name) => name.includes("elaboracao"));
  const controleQualidadeStart = firstPhaseEntry(details?.phases_history ?? [], (name) =>
    name.includes("controle de qualidade"),
  );
  const apresentacaoStart = firstPhaseEntry(details?.phases_history ?? [], (name) => name.includes("apresentacao"));
  const demandaAprovadaStart = firstPhaseEntry(details?.phases_history ?? [], (name) => name.includes("aprovada"));
  const laudoFim =
    controleQualidadeStart ??
    apresentacaoStart ??
    demandaAprovadaStart ??
    (isFilled(dataApresentacao) ? parseDate(dataApresentacao)?.toISOString() ?? null : null);
  const tmElaboracaoLaudoDias =
    elaboracaoStart && laudoFim && laudoDone ? diffDaysBetween(elaboracaoStart, laudoFim) : null;
  const tmElaboracaoAetAepDias =
    (tipoDemanda === "AEP" || tipoDemanda === "AET") && elaboracaoStart && laudoFim
      ? diffDaysBetween(elaboracaoStart, laudoFim)
      : null;
  const visitaStart = agendamentoStart ?? triagemStart;
  const tmElaboracaoRelatorioVisitaDias =
    visitaStart && actualVisitDate ? diffDaysBetween(visitaStart, actualVisitDate.toISOString()) : null;
  const firstAepStart = sortedPhases.find((phase) => normalizeText(phase.phase?.name).includes("aep"))?.firstTimeIn;
  const firstAetStart = sortedPhases.find((phase) => normalizeText(phase.phase?.name).includes("aet"))?.firstTimeIn;
  const finalClienteStart = sortedPhases.find((phase) => {
    const n = normalizeText(phase.phase?.name);
    return n.includes("aprov") || n.includes("pgr") || n.includes("cliente");
  })?.firstTimeIn;
  const cicloAepFinalizadoDias =
    firstAepStart && finalClienteStart ? diffDaysBetween(firstAepStart, finalClienteStart) : null;
  const cicloAetFinalizadoDias =
    firstAetStart && finalClienteStart ? diffDaysBetween(firstAetStart, finalClienteStart) : null;

  const debugFields: DashboardRow["debugFields"] = [
    {
      metric: "Gestor da Conta",
      source: gestorContaResolved?.source ?? "default",
      fieldId: gestorContaResolved?.fieldId,
      fieldLabel: gestorContaResolved?.fieldLabel,
      value: gestorContaFromField || DEFAULT_GESTOR_CONTA,
    },
    {
      metric: "Responsável pela Elaboração",
      source: responsavelElaboracaoResolved?.source ?? "default",
      fieldId: responsavelElaboracaoResolved?.fieldId,
      fieldLabel: responsavelElaboracaoResolved?.fieldLabel,
      value: responsavelElaboracao || "-",
    },
    {
      metric: "Data Solicitação",
      source: dataSolicitacaoResolved?.source ?? "default",
      fieldId: dataSolicitacaoResolved?.fieldId,
      fieldLabel: dataSolicitacaoResolved?.fieldLabel,
      value: dataSolicitacao || "-",
    },
    {
      metric: "Dia Visita Planejada",
      source: diaVisitaPlanejadaResolved?.source ?? "default",
      fieldId: diaVisitaPlanejadaResolved?.fieldId,
      fieldLabel: diaVisitaPlanejadaResolved?.fieldLabel,
      value: diaVisitaPlanejada || "-",
    },
    {
      metric: "Visita Técnica",
      source: visitaTecnicaResolved?.source ?? "default",
      fieldId: visitaTecnicaResolved?.fieldId,
      fieldLabel: visitaTecnicaResolved?.fieldLabel,
      value: visitaTecnica || (visitaRealizadaPorRelatorio ? "Confirmada por anexo de relatório elaborado" : "-"),
    },
    {
      metric: "Visita Obrigatória",
      source: visitaObrigatoriaFonte,
      fieldId: visitaObrigatoriaResolved?.fieldId,
      fieldLabel: visitaObrigatoriaResolved?.fieldLabel,
      value: visitaObrigatoria ? "Sim" : "Não",
    },
    {
      metric: "Laudo Final",
      source: laudoFinalResolved?.source ?? "default",
      fieldId: laudoFinalResolved?.fieldId,
      fieldLabel: laudoFinalResolved?.fieldLabel,
      value: laudoFinal || "-",
    },
    {
      metric: "Data Apresentação",
      source: dataApresentacaoResolved?.source ?? "default",
      fieldId: dataApresentacaoResolved?.fieldId,
      fieldLabel: dataApresentacaoResolved?.fieldLabel,
      value: dataApresentacao || "-",
    },
    {
      metric: "Tipo Análise",
      source: tipoAnaliseResolved?.source ?? "default",
      fieldId: tipoAnaliseResolved?.fieldId,
      fieldLabel: tipoAnaliseResolved?.fieldLabel,
      value: tipoAnalise || "-",
    },
    {
      metric: "Tipo Demanda",
      source: tipoDemandaResolved?.source ?? "heuristica",
      fieldId: tipoDemandaResolved?.fieldId,
      fieldLabel: tipoDemandaResolved?.fieldLabel,
      value: tipoDemandaResolved?.value ?? tipoSource,
    },
    {
      metric: "Grupo Empresa",
      source: grupoEmpresaResolved?.source ?? (grupoEmpresa ? "fallback-titulo" : "default"),
      fieldId: grupoEmpresaResolved?.fieldId,
      fieldLabel: grupoEmpresaResolved?.fieldLabel || "Grupo Econômico (Conforme BR NET)",
      value: grupoEmpresa || grupoEmpresaRaw || "-",
    },
    {
      metric: "Quórum",
      source: quorumResolved?.source ?? "default",
      fieldId: quorumResolved?.fieldId,
      fieldLabel: quorumResolved?.fieldLabel,
      value: quorumRaw || "-",
    },
  ];

  return {
    id: card.id,
    empresa,
    grupoEmpresa,
    tier,
    squad,
    etiqueta,
    faseAtual,
    agingDias: agingAjustado,
    entregaPrevistaAep,
    aepAtrasado,
    statusCopsoq,
    quorumAtingido,
    relatorioAep,
    laudoFinal,
    quadroAtivosNr1,
    dataSolicitacao,
    dataInicioFluxo: primeiroMovimento ?? null,
    diaVisitaPlanejada,
    visitaTecnica,
    visitaObrigatoria,
    visitaObrigatoriaFonte,
    dataApresentacao,
    dataFinalizacaoCliente: finalClienteStart ?? null,
    rootCardId: rootCard.id,
    executionCardId: card.id,
    relatedCopsoqCardIds:
      context?.linkedCopsoqCards?.map((item) => String(item.id ?? "")).filter(Boolean) ??
      (copsoqCard?.id ? [copsoqCard.id] : []),
    relationSource: context?.relationSource ?? (copsoqCard ? "legacy-diagnostic" : "none"),
    gestorConta: gestorContaFromField || DEFAULT_GESTOR_CONTA,
    responsavelElaboracao,
    ativosAdm,
    ativosOp,
    operational: {
      ...health,
      stepper,
      etapaAtualIndex,
    },
    hasHistoricalBottleneck: audit.hasHistoricalBottleneck,
    leadTimeTotalDays: audit.leadTimeTotalDays,
    esperaAteVisitaDias: audit.waitUntilVisitDays,
    tempoParaAgendarVisitaDias,
    tempoEntreAgendamentoEVisitaDias,
    tempoKickoffDias,
    tmElaboracaoLaudoDias,
    tmElaboracaoAetAepDias,
    tmElaboracaoRelatorioVisitaDias,
    cicloAepFinalizadoDias,
    cicloAetFinalizadoDias,
    tipoAnalise,
    tipoDemanda,
    serviceDemandTypes: servicePlan.demands,
    servicePackageLabel: servicePlan.label,
    servicePackageSource: servicePlan.source,
    phasesHistory: details?.phases_history ?? [],
    nr1Milestones: {
      visitaObrigatoria,
      visitaObrigatoriaFonte,
      visitaRealizada: visitaDone,
      copsoqPendente,
      emElaboracaoAetAep,
      laudoEmitido: laudoDone,
      pgrConcluido: pgrDone,
      slaAtualDias,
      slaAtualLimiteDias,
    },
    debugFields,
  };
}

export function semaforoClass(color: StepColor) {
  if (color === "verde") return "bg-primary/15 text-primary";
  if (color === "amarelo") return "bg-secondary/30 text-foreground";
  if (color === "vermelho") return "bg-destructive/15 text-destructive";
  return "bg-muted text-muted-foreground";
}

export function semaforoDotClass(color: StepColor) {
  if (color === "verde") return "bg-primary";
  if (color === "amarelo") return "bg-secondary";
  if (color === "vermelho") return "bg-destructive";
  return "bg-muted-foreground";
}

export function riskClasses(risk: HistoryAuditItem["risk"]) {
  if (risk === "critical") return "bg-destructive/70";
  if (risk === "warning") return "bg-secondary";
  return "bg-primary";
}
