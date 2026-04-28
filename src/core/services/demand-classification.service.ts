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

const AEP_FIELD_IDS = new Set(["laudo_copsoq_aep"]);
const PSIC_FIELD_IDS = new Set([
  "laudo_copsoq_mapeamento_psicossocial",
  "servi_o_solicitado_mapeamento_psicossocial_nr1",
]);
const RDT_FIELD_IDS = new Set(["servi_o_solicitado_rdt"]);
const PGR_FIELD_IDS = new Set(["servi_o_solicitado_pgr"]);

export function normalizeClassText(value: Primitive | string | undefined) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function hasToken(source: string, token: string) {
  return new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`).test(source);
}

function isFilled(value: Primitive | string | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function classifyText(source: string): PesquisaTipo | null {
  const normalized = normalizeClassText(source);
  const hasPsic = normalized.includes("mapeamento") || normalized.includes("psicossocial");
  const hasAet =
    hasToken(normalized, "aet") ||
    hasToken(normalized, "ats") ||
    normalized.includes("analise ergonomica do trabalho");
  const hasAep = hasToken(normalized, "aep") || normalized.includes("analise ergonomica preliminar");

  if (hasAet && !hasAep) return "AET";
  if (hasPsic && !hasAet) return "PSICOSSOCIAL";
  if (hasAep && !hasAet) return "AEP";
  return null;
}

function classifyFields(fields: FieldLike[]) {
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
    if (PSIC_FIELD_IDS.has(id)) hasPsic = true;

    const labelOrId = `${id} ${label}`;
    const labelHasBoth = labelOrId.includes("aep") && labelOrId.includes("aet");
    if (!labelHasBoth && (hasToken(labelOrId, "aet") || hasToken(labelOrId, "ats"))) hasAet = true;
    if (!labelHasBoth && hasToken(labelOrId, "aep")) hasAep = true;
    if (labelOrId.includes("mapeamento") || labelOrId.includes("psicossocial")) hasPsic = true;

    const valueType = classifyText(value);
    if (valueType === "AET") hasAet = true;
    if (valueType === "AEP") hasAep = true;
    if (valueType === "PSICOSSOCIAL") hasPsic = true;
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

export function inferRoadmapTipoDemanda(card: { title: string; fields?: FieldLike[] }): FlowDemandType {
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

export function pesquisaTipoToDemandType(tipo: PesquisaTipo): FlowDemandType {
  return tipo === "PSICOSSOCIAL" ? "MAPEAMENTO PSIC." : tipo;
}
