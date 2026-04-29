import type { Primitive } from "@/src/types/dashboard";

export type PipefyFieldLike = {
  field?: { id?: string | null; label?: string | null } | null;
  report_value?: Primitive;
};

export type ResolvedPipefyField = {
  value: string;
  fieldId: string;
  fieldLabel?: string;
  source: "field-id";
};

export function normalizeFieldText(value: Primitive | string | undefined) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isFieldFilled(value: Primitive | string | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

export function parseFieldMap(fields: PipefyFieldLike[]) {
  const out: Record<string, Primitive> = {};
  fields.forEach((item) => {
    const id = item.field?.id;
    if (id) out[id] = item.report_value ?? null;
  });
  return out;
}

export function resolveFieldById(fields: PipefyFieldLike[], possibleIds: readonly string[]): ResolvedPipefyField | null {
  const wanted = new Set(possibleIds);
  for (const item of fields) {
    const id = item.field?.id;
    if (!id || !wanted.has(id) || !isFieldFilled(item.report_value)) continue;
    return {
      value: String(item.report_value),
      fieldId: id,
      fieldLabel: item.field?.label ?? undefined,
      source: "field-id",
    };
  }
  return null;
}

export function pickFieldById(fields: PipefyFieldLike[], possibleIds: readonly string[]) {
  return resolveFieldById(fields, possibleIds)?.value ?? null;
}

export function hasAnyFilledFieldId(fields: PipefyFieldLike[], possibleIds: readonly string[]) {
  return Boolean(resolveFieldById(fields, possibleIds));
}
