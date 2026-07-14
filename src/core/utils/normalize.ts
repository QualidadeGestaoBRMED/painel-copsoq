// Normalização de strings — variantes públicas com semântica explícita.
// Antes existiam ~8 cópias com pequenas diferenças espalhadas pelos services.

// Base: NFD + sem diacríticos + lower + trim. Mantém pontuação e espaços.
// Use quando precisar comparar texto humano respeitando palavras.
export function normalizeText(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// Solto: normalizeText + qualquer não-alfanumérico vira espaço único.
// Use em buscas e filtros onde "H-TECH" deve casar com "h tech" e "h.tech".
export function normalizeLoose(value: string | null | undefined): string {
  return normalizeText(value).replace(/[^a-z0-9]+/g, " ").trim();
}

// Chave: normalizeLoose colapsado em espaços únicos.
// Use como chave de comparação ou agrupamento.
export const normalizeKey = normalizeLoose;

// Compacta: normalizeText sem nenhum não-alfanumérico (nem espaços).
// Use quando precisar comparar fases do Pipefy ignorando formatação ("Em Pesquisa" ≡ "EmPesquisa").
export function normalizePhaseKey(value: string | null | undefined): string {
  return normalizeText(value).replace(/[^a-z0-9]/g, "");
}

// Slug: normalizeLoose com hífens no lugar de espaços, limitado em tamanho.
// Use em nomes de arquivo e URLs ("Indústria Boa Colheita Ltda" → "industria-boa-colheita-ltda").
export function slugify(value: string | null | undefined, maxLength = 40): string {
  return normalizeLoose(value).replace(/\s+/g, "-").slice(0, maxLength).replace(/-+$/, "");
}
