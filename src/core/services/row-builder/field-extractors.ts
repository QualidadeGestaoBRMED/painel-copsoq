import { normalizeText } from "@/src/core/utils/normalize";
import type { Primitive } from "@/src/types/dashboard";

export type FieldEntry = { id: string; label: string; value: Primitive };

function isFilled(value: Primitive | string | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

export function parseFieldEntries(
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

export function parseFields(
  fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>,
) {
  const out: Record<string, Primitive> = {};
  fields.forEach((item) => {
    if (item?.field?.id) out[item.field.id] = item.report_value;
  });
  return out;
}

export function pickField(map: Record<string, Primitive>, possibleIds: readonly string[]) {
  for (const id of possibleIds) {
    const value = map[id];
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value);
  }
  return null;
}

export type ResolveFieldResult = {
  value: string;
  fieldId: string;
  fieldLabel: string | undefined;
  source: "field-id" | "field-label";
};

export function resolveField(
  entries: FieldEntry[],
  possibleIds: readonly string[],
  labelHints: string[] = [],
): ResolveFieldResult | null {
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

// Tenta inferir o nome do grupo a partir do raw field do Pipefy. Cai em fallbacks:
// JSON com group_name → "Empresa (Grupo)" → primeira parêntese encontrada.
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

// Extrai nome da empresa do campo BR NET. Aceita JSON, KV inline e título com sufixo de grupo.
export function extractCompanyName(raw: string | null, fallbackTitle: string | null): string {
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
