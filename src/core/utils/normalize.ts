// Normalização de strings — variantes públicas com semântica explícita.
// Antes existiam ~8 cópias com pequenas diferenças espalhadas pelos services.

// Cache de normalização. O painel chama normalizeText na ordem de 10^5 vezes por
// keystroke (filtros, status da jornada, nomes de fase do Pipefy) sempre sobre o
// mesmo vocabulário pequeno: ~700 empresas e ~30 nomes de fase. Sem cache cada
// chamada custa NFD + regex + toLowerCase (~0,3 µs); com cache é um get de Map.
// O teto evita crescimento indefinido no processo de sync, que passa por muito
// mais texto distinto que a tela.
const NORMALIZE_CACHE_LIMIT = 20_000;
const normalizeCache = new Map<string, string>();

// Base: NFD + sem diacríticos + lower + trim. Mantém pontuação e espaços.
// Use quando precisar comparar texto humano respeitando palavras.
export function normalizeText(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  const cached = normalizeCache.get(raw);
  if (cached !== undefined) return cached;

  const normalized = raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

  if (normalizeCache.size >= NORMALIZE_CACHE_LIMIT) normalizeCache.clear();
  normalizeCache.set(raw, normalized);
  return normalized;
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
