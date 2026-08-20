import type { DashboardKpiPage } from "@/src/components/dashboard/dashboard-big-numbers";

// Estado de tela do dashboard guardado no caminho de saída para uma rota
// interna (/participantes e /reenvio). Navegar desmonta a página e o React perde
// filtros e modal aberto; sem isto o "voltar" cai num painel recém-bootado.
//
// sessionStorage em vez de URL: são sete campos de UI que não fazem sentido em
// link compartilhado, e o snapshot é lido uma única vez — quem chega ao
// /dashboard por outro caminho não herda modal aberto de uma visita anterior.
// Cada ida para a rota grava um snapshot novo, então ir e voltar várias vezes
// continua funcionando.

const KEY = "painel:dashboard-return:v1";

export type DashboardReturnState = {
  /** Card da empresa aberto no modal (`row.id`), não o card da pesquisa. */
  cardId: string | null;
  kpiPage: DashboardKpiPage;
  companySearch: string;
  squadFilter: string;
  tierFilter: string;
  grupoEmpresaFilter: string;
  responsavelFilter: string;
  gestorFilter: string;
};

function readRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveDashboardReturnState(state: DashboardReturnState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Aba privada ou quota cheia: o voltar só perde o estado, nada quebra.
  }
}

/** Sem consumir: diz se dá para voltar para um painel que ficou esperando. */
export function hasDashboardReturnState(): boolean {
  return readRaw() !== null;
}

export function takeDashboardReturnState(): DashboardReturnState | null {
  const raw = readRaw();
  if (!raw) return null;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Ignora: no pior caso o snapshot é reaplicado uma vez.
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DashboardReturnState>;
    const text = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);
    return {
      cardId: typeof parsed.cardId === "string" && parsed.cardId ? parsed.cardId : null,
      kpiPage: parsed.kpiPage === "original" ? "original" : "empresa",
      companySearch: text(parsed.companySearch, ""),
      squadFilter: text(parsed.squadFilter, "todos"),
      tierFilter: text(parsed.tierFilter, "todos"),
      grupoEmpresaFilter: text(parsed.grupoEmpresaFilter, "todos"),
      responsavelFilter: text(parsed.responsavelFilter, "todos"),
      gestorFilter: text(parsed.gestorFilter, "todos"),
    };
  } catch {
    return null;
  }
}
