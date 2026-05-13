import { AUDIT_THRESHOLDS } from "@/src/core/constants/audit.constants";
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

import {
  extractCompanyName,
  extractGroupName,
  parseFieldEntries,
  parseFields,
  pickField,
  resolveField,
} from "@/src/core/services/row-builder/field-extractors";
export { extractGroupName };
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

// Normaliza\u00e7\u00e3o centralizada em src/core/utils/normalize.ts.
export { normalizeText } from "@/src/core/utils/normalize";
import { normalizeText } from "@/src/core/utils/normalize";

export function isFilled(value: Primitive | string | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

// Cálculos de data centralizados em src/core/utils/dates.ts. Reexportamos pra
// não quebrar imports existentes.
import {
  businessDaysBetweenDates,
  dateToDays,
  diffDaysBetween,
} from "@/src/core/utils/dates";
export { dateToDays, diffDaysBetween };

import { toBoolLike } from "@/src/core/utils/booleans";
export { toBoolLike };

// Parsing/format de datas reexportados de utils/dates.ts.
export { parseDate, formatDate, formatDays } from "@/src/core/utils/dates";
import { parseDate } from "@/src/core/utils/dates";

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



import { buildAudit } from "@/src/core/services/row-builder/audit";
export { buildAudit };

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
