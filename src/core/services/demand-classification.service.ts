import type { FlowDemandType, PesquisaTipo, Primitive } from "@/src/types/dashboard";

type FieldLike = {
  field?: { id?: string | null; label?: string | null } | null;
  report_value?: Primitive;
};

const AET_FIELD_IDS = new Set([
  "qu_rum_atingido_aet",
  "relat_rio_copsoq_pdf_aet",
  "relat_rio_copsoq_excel_aet",
  "confirmar_envio_da_pesquisa_copsoq_aos_colaboradores_aet",
  "anexar_laudo_aet",
  "laudo_copsoq_aet",
  "confirmar_cria_o_de_card_aet",
  "criar_cards_filhos_solu_o_direcionada_aet",
]);

const AEP_FIELD_IDS = new Set(["laudo_copsoq_aep", "confirmar_cria_o_de_card_aep"]);
// Fields where the requester states the service outright. They win over the
// AET-suffixed automation fields, which some forms fill even on AEP cards.
const OBJETIVO_FIELD_ID = "objetivo_da_an_lise";
const ETIQUETA_SERVICO_FIELD_ID = "etiqueta_de_servi_o";
const SOMENTE_PSIC_FIELD_ID = "somente_mapeamento_psicossocial";
const PSIC_SERVICE_FIELD_ID = "servi_o_solicitado_mapeamento_psicossocial_nr1";
const RDT_FIELD_IDS = new Set(["servi_o_solicitado_rdt", "confirmar_cria_o_de_card_rdt"]);
const PGR_FIELD_IDS = new Set(["servi_o_solicitado_pgr", "confirmar_cria_o_de_card_pgr"]);
const SERVICE_FIELD_IDS = new Set([
  "criar_cards_filhos_nr1_oficial",
  "criar_cards_filhos_nr1",
  "servi_o_solicitado_aet_aep",
  "servi_o_solicitado_rdt",
  "servi_o_solicitado_mapeamento_psicossocial_nr1",
  "servi_o_solicitado_pgr",
  "servi_o_que_ser_executado",
  "tipo_de_tipo",
  "tipo_de_demanda",
  "tipo",
  "tipo_de_documento_secundario",
  "etiqueta_de_servi_o",
  "etiqueta_de_checklist",
  "etiqueta_st",
  "etiquetas_ajuste",
]);

const DEMAND_ORDER: FlowDemandType[] = ["RDT", "AEP", "AET", "MAPEAMENTO PSIC.", "PGR", "OUTROS"];

export type RoadmapServicePlan = {
  demands: FlowDemandType[];
  label: string;
  source: string;
};

import { normalizeText as normalizeClassText, normalizeLoose } from "@/src/core/utils/normalize";
import { isFilled } from "@/src/core/utils/values";

function hasToken(source: string, token: string) {
  return new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`).test(source);
}

function isExplicitPsicServiceField(item: FieldLike) {
  const id = normalizeClassText(item.field?.id);
  const label = normalizeLoose(item.field?.label);
  const value = normalizeLoose(item.report_value);
  const isServiceField =
    id === PSIC_SERVICE_FIELD_ID || label === "servico solicitado mapeamento psicossocial nr1";

  return isServiceField && value === "mapeamento psicossocial nr1";
}

function classifyText(source: string): PesquisaTipo | null {
  const normalized = normalizeClassText(source);
  const hasAet =
    hasToken(normalized, "aet") ||
    hasToken(normalized, "ats") ||
    normalized.includes("analise ergonomica do trabalho");
  const hasAep = hasToken(normalized, "aep") || normalized.includes("analise ergonomica preliminar");

  if (hasAet && !hasAep) return "AET";
  if (hasAep && !hasAet) return "AEP";
  return null;
}

function appendDemand(out: Set<FlowDemandType>, demand: FlowDemandType) {
  if (demand === "OUTROS") return;
  out.add(demand);
}

function classifyServiceText(source: string) {
  const normalized = normalizeClassText(source);
  const demands = new Set<FlowDemandType>();
  const hasAet =
    hasToken(normalized, "aet") ||
    hasToken(normalized, "ats") ||
    normalized.includes("analise ergonomica do trabalho");
  const hasAep = hasToken(normalized, "aep") || normalized.includes("analise ergonomica preliminar");

  if (hasAep) appendDemand(demands, "AEP");
  if (hasAet) appendDemand(demands, "AET");
  if (hasToken(normalized, "rdt") || hasToken(normalized, "erd")) appendDemand(demands, "RDT");
  if (hasToken(normalized, "pgr")) appendDemand(demands, "PGR");

  return Array.from(demands).sort((a, b) => DEMAND_ORDER.indexOf(a) - DEMAND_ORDER.indexOf(b));
}

function serviceLabel(demands: FlowDemandType[]) {
  if (demands.includes("AEP") && demands.includes("AET")) return "Pacote AEP -> AET";
  if (demands.length === 1) return demands[0] === "MAPEAMENTO PSIC." ? "Mapeamento Psicossocial" : demands[0];
  if (demands.length > 1) return demands.map((demand) => (demand === "MAPEAMENTO PSIC." ? "Mapeamento Psicossocial" : demand)).join(" -> ");
  return "Aguardando definição";
}

function classifyExplicitType(fields: FieldLike[]): PesquisaTipo | null {
  const valueOf = (fieldId: string) => {
    const item = fields.find((field) => normalizeClassText(field.field?.id) === fieldId);
    return item && isFilled(item.report_value) ? normalizeClassText(String(item.report_value)) : "";
  };
  const etiqueta = valueOf(ETIQUETA_SERVICO_FIELD_ID);
  if (valueOf(SOMENTE_PSIC_FIELD_ID) === "sim" || etiqueta.includes("mapeamento psicossocial")) return "PSICOSSOCIAL";
  return classifyText(valueOf(OBJETIVO_FIELD_ID)) ?? classifyText(etiqueta);
}

function classifyFields(fields: FieldLike[]) {
  if (!fields.some(isExplicitPsicServiceField)) {
    const explicitType = classifyExplicitType(fields);
    if (explicitType) return explicitType;
  }

  let hasAet = false;
  let hasAep = false;
  let hasPsic = false;

  fields.forEach((item) => {
    const id = normalizeClassText(item.field?.id);
    const label = normalizeClassText(item.field?.label);
    const value = normalizeClassText(item.report_value);
    if (!isFilled(item.report_value)) return;

    if (AET_FIELD_IDS.has(id)) hasAet = true;
    if (AEP_FIELD_IDS.has(id)) hasAep = true;
    if (isExplicitPsicServiceField(item)) hasPsic = true;

    const labelOrId = `${id} ${label}`;
    const labelHasBoth = labelOrId.includes("aep") && labelOrId.includes("aet");
    if (!labelHasBoth && (hasToken(labelOrId, "aet") || hasToken(labelOrId, "ats"))) hasAet = true;
    if (!labelHasBoth && hasToken(labelOrId, "aep")) hasAep = true;

    const valueType = classifyText(value);
    if (valueType === "AET") hasAet = true;
    if (valueType === "AEP") hasAep = true;
  });

  if (hasAet) return "AET" as const;
  if (hasPsic) return "PSICOSSOCIAL" as const;
  if (hasAep) return "AEP" as const;
  return null;
}

export function inferCopsoqTipoDemanda(card: { title: string; fields?: FieldLike[] }, fallback: PesquisaTipo = "AEP"): PesquisaTipo {
  const fieldType = classifyFields(card.fields ?? []);
  if (fieldType) return fieldType;

  const source = [card.title, ...(card.fields ?? []).map((item) => String(item.report_value ?? ""))].join(" | ");
  return classifyText(source) ?? fallback;
}

export function resolveDemandTypeFromExecutionCard(card: { title: string; fields?: FieldLike[] }): FlowDemandType {
  const fieldType = classifyFields(card.fields ?? []);
  if (fieldType === "PSICOSSOCIAL") return "MAPEAMENTO PSIC.";
  if (fieldType) return fieldType;

  const filledIds = new Set(
    (card.fields ?? [])
      .filter((item) => isFilled(item.report_value))
      .map((item) => normalizeClassText(item.field?.id)),
  );
  if (Array.from(RDT_FIELD_IDS).some((id) => filledIds.has(id))) return "RDT";
  if (Array.from(PGR_FIELD_IDS).some((id) => filledIds.has(id))) return "PGR";

  const source = [card.title, ...(card.fields ?? []).map((item) => String(item.report_value ?? ""))].join(" | ");
  const textType = classifyText(source);
  if (textType === "PSICOSSOCIAL") return "MAPEAMENTO PSIC.";
  if (textType) return textType;

  const normalized = normalizeClassText(source);
  if (hasToken(normalized, "rdt") || hasToken(normalized, "erd")) return "RDT";
  if (hasToken(normalized, "pgr")) return "PGR";
  return "OUTROS";
}

export function resolveServicePlanFromRootCard(card: { title: string; fields?: FieldLike[] }): RoadmapServicePlan {
  const serviceDemandSet = new Set<FlowDemandType>();
  let source = "heuristica";

  (card.fields ?? []).forEach((item) => {
    if (!isFilled(item.report_value)) return;

    const id = normalizeClassText(item.field?.id);
    const value = normalizeClassText(item.report_value);
    if (isExplicitPsicServiceField(item)) {
      appendDemand(serviceDemandSet, "MAPEAMENTO PSIC.");
      source = `campo:${PSIC_SERVICE_FIELD_ID}`;
      return;
    }

    if (SERVICE_FIELD_IDS.has(id)) {
      const valueDemands = classifyServiceText(value);
      valueDemands.forEach((demand) => appendDemand(serviceDemandSet, demand));
      if (valueDemands.length > 0) source = `campo:${id}`;
      return;
    }

    if (RDT_FIELD_IDS.has(id)) {
      appendDemand(serviceDemandSet, "RDT");
      source = `campo:${id}`;
    }
    if (PGR_FIELD_IDS.has(id)) {
      appendDemand(serviceDemandSet, "PGR");
      source = `campo:${id}`;
    }
    if (AET_FIELD_IDS.has(id)) {
      appendDemand(serviceDemandSet, "AET");
      source = `campo:${id}`;
    }
    if (AEP_FIELD_IDS.has(id)) {
      appendDemand(serviceDemandSet, "AEP");
      source = `campo:${id}`;
    }
  });

  if (serviceDemandSet.size === 0) {
    classifyServiceText([card.title, ...(card.fields ?? []).map((item) => String(item.report_value ?? ""))].join(" | ")).forEach(
      (demand) => appendDemand(serviceDemandSet, demand),
    );
  }

  if (serviceDemandSet.size === 0) {
    const fallback = inferRoadmapTipoDemanda(card);
    appendDemand(serviceDemandSet, fallback);
  }

  const demands = Array.from(serviceDemandSet).sort((a, b) => DEMAND_ORDER.indexOf(a) - DEMAND_ORDER.indexOf(b));
  const finalDemands = demands.length > 0 ? demands : (["OUTROS"] as FlowDemandType[]);

  return {
    demands: finalDemands,
    label: serviceLabel(finalDemands),
    source,
  };
}

export const inferRoadmapTipoDemanda = resolveDemandTypeFromExecutionCard;
export const inferRoadmapServicePlan = resolveServicePlanFromRootCard;

export function pesquisaTipoToDemandType(tipo: PesquisaTipo): FlowDemandType {
  return tipo === "PSICOSSOCIAL" ? "MAPEAMENTO PSIC." : tipo;
}
