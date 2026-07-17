// Aliases amigáveis do quórum: a UI e a URL do painel usam nomes curtos
// ("setor", "ghe", "geral"), e só o servidor traduz para os parâmetros crus
// da API externa ("por_ghe_setor" etc.). Assim ninguém precisa digitar
// `agrupamento=por_ghe_setor` na mão nem conhecer a grafia interna da API.

import type { QuorumAgrupamento, QuorumPolitica } from "@/src/types/dashboard";

export const QUORUM_VISTA_ALIASES: Record<string, QuorumAgrupamento> = {
  setor: "por_ghe_setor",
  ghe: "por_ghe",
  geral: "geral",
};

export const QUORUM_POLITICA_ALIASES: Record<string, QuorumPolitica> = {
  padrao: "padrao",
  hibrida: "hibrida",
};

export type QuorumVistaAlias = keyof typeof QUORUM_VISTA_ALIASES;
export type QuorumPoliticaAlias = keyof typeof QUORUM_POLITICA_ALIASES;

export const QUORUM_VISTA_DEFAULT: QuorumVistaAlias = "setor";
export const QUORUM_POLITICA_DEFAULT: QuorumPoliticaAlias = "padrao";

export const QUORUM_VISTA_OPTIONS: Array<{ alias: QuorumVistaAlias; label: string }> = [
  { alias: "setor", label: "Por setor" },
  { alias: "ghe", label: "Por GHE" },
  { alias: "geral", label: "Geral" },
];

export const QUORUM_POLITICA_OPTIONS: Array<{ alias: QuorumPoliticaAlias; label: string }> = [
  { alias: "padrao", label: "Padrão" },
  { alias: "hibrida", label: "Híbrida" },
];

// Retorna o parâmetro cru da API para um alias, ou null se o alias for inválido.
export function resolveVista(alias: string | null | undefined): QuorumAgrupamento | null {
  return QUORUM_VISTA_ALIASES[String(alias ?? "").trim()] ?? null;
}

export function resolvePolitica(alias: string | null | undefined): QuorumPolitica | null {
  return QUORUM_POLITICA_ALIASES[String(alias ?? "").trim()] ?? null;
}
