import "server-only";

import type { QuorumAgrupamento, QuorumPolitica, QuorumStatus } from "@/src/types/dashboard";

// Cliente da API externa de quórum (mesma API COPSOQ do reenvio).
// Contrato: GET /api/v2/cards/{card_id}/status-quorum — calcula o quórum a
// partir da tabela `participantes`. Header obrigatório: X-API-Key.
//
// Reaproveita as credenciais do reenvio como fallback (mesmo host/chave
// mestra), então nenhum secret novo é obrigatório para funcionar.

function baseUrl() {
  return (process.env.QUORUM_API_BASE_URL || process.env.REENVIO_API_BASE_URL || process.env.API_URL || "")
    .trim()
    .replace(/\/+$/, "");
}

function apiKey() {
  return (process.env.QUORUM_API_KEY || process.env.REENVIO_API_KEY || "").trim();
}

export class QuorumRemoteError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function fetchQuorumStatus(
  cardId: string,
  params: { agrupamento: QuorumAgrupamento; politica: QuorumPolitica },
): Promise<QuorumStatus> {
  const base = baseUrl();
  const key = apiKey();
  if (!base || !key) {
    throw new QuorumRemoteError(
      "API de quórum não configurada no servidor (QUORUM_API_BASE_URL/QUORUM_API_KEY).",
      500,
    );
  }

  const url = new URL(`${base}/api/v2/cards/${cardId}/status-quorum`);
  url.searchParams.set("agrupamento", params.agrupamento);
  url.searchParams.set("politica_amostragem", params.politica);

  const response = await fetch(url, { headers: { "X-API-Key": key }, cache: "no-store" });

  const text = await response.text();
  let payload: Record<string, unknown> = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      // Detalhe de autenticação é problema de configuração do servidor, não
      // do usuário final — nunca repassar a mensagem crua.
      throw new QuorumRemoteError(
        "Falha de autenticação com a API de quórum. Verifique QUORUM_API_KEY no servidor.",
        502,
      );
    }
    const fallback =
      response.status === 429
        ? "Muitas consultas de quórum na API — aguarde um instante."
        : `Erro ${response.status} ao consultar o quórum.`;
    const detail = typeof payload.detail === "string" && payload.detail ? payload.detail : fallback;
    throw new QuorumRemoteError(detail, response.status);
  }

  return payload as unknown as QuorumStatus;
}
