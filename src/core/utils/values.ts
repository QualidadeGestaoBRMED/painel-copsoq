import type { Primitive } from "@/src/types/dashboard";

export function isFilled(value: Primitive | string | undefined) {
  return value !== undefined && value !== null && String(value).trim() !== "";
}
