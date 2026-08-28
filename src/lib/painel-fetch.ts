import type { ParticipanteFieldError } from "@/src/types/participante";

// Cliente das rotas do próprio painel (BFF), usado pelas telas de participante.
// Nasceu dentro de `participantes-panel.tsx` e saiu de lá quando o histórico
// virou componente à parte: as duas telas falam com o mesmo BFF e precisam
// tratar erro do mesmo jeito — inclusive o `fieldErrors` do 422, que é o que
// permite marcar o campo em vez de só mostrar uma mensagem.
//
// Nada de `throw`: o resultado é um union, e quem chama decide o que a tela faz.
// Erro de rede vira `status: 0` para não se confundir com resposta da API.
export type FetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; fieldErrors: ParticipanteFieldError[] };

export async function callApi<T>(url: string, init?: RequestInit): Promise<FetchResult<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json", ...(init?.headers ?? {}) } : init?.headers,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: (payload as { error?: string }).error ?? "Falha na requisição.",
        fieldErrors: (payload as { fieldErrors?: ParticipanteFieldError[] }).fieldErrors ?? [],
      };
    }
    return { ok: true, data: payload as T };
  } catch {
    return { ok: false, status: 0, error: "Falha de rede ao falar com o painel.", fieldErrors: [] };
  }
}
