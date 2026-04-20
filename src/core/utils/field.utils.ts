import type { Primitive } from "@/src/types/dashboard";

export function parseFields(
  fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>,
) {
  const out: Record<string, Primitive> = {};
  fields.forEach((item) => {
    if (item?.field?.id) out[item.field.id] = item.report_value;
  });
  return out;
}

