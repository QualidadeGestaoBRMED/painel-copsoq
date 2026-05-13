import { normalizeText } from "@/src/core/utils/normalize";

// Conversor "fuzzy" de strings vindas do Pipefy em booleano:
// - aceita variações comuns em PT/EN ("Sim", "Yes", "Atingido", "OK", "Não", "Pendente").
// - retorna null quando não bate com nenhum padrão (campo realmente em branco/desconhecido).
export function toBoolLike(value: string | null | undefined) {
  if (value === null || value === undefined) return null;
  const clean = normalizeText(value);
  if (!clean) return null;
  if (["nao", "false", "pendente", "no", "nao atingido"].some((k) => clean.includes(k))) return false;
  if (["sim", "true", "atingido", "ok", "yes"].some((k) => clean.includes(k))) return true;
  return null;
}

// Atalho: retorna true só quando o valor é claramente afirmativo. Não confunde
// `null`/`undefined`/desconhecido com `false`.
export function isYes(value: string | null | undefined) {
  return toBoolLike(value) === true;
}
