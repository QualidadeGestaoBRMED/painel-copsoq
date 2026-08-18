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

// Tradução status → mensagem apresentável. A API externa escreve o `detail` para
// quem conhece o schema dela; aqui fica só o que o operador do painel consegue
// interpretar, e quando dá, o que ele pode fazer a respeito.
function mensagemParaOperador(status: number) {
  // 404 = a API não tem a avaliação. A causa de longe mais comum é a pesquisa ser
  // anterior a 08/07/2026, quando essa base passou a existir — mesma raiz do 404
  // do cadastro de participantes, então a explicação ao operador é a mesma.
  if (status === 404) {
    return "Quórum indisponível para esta pesquisa. Pesquisas anteriores a 08/07/2026 não têm esse recurso disponível.";
  }
  if (status === 429) return "Muitas consultas de quórum na API — aguarde um instante.";
  if (status >= 500) return "A API de quórum está indisponível no momento.";
  return "Não foi possível calcular o quórum desta pesquisa.";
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

    // O `detail` da API externa é escrito para quem conhece as regras internas
    // dela — cita a tabela (`avaliacoes`), o id da avaliação, "importe em lote",
    // "endpoint", "execute o webhook". Quem abre o painel não conhece nada disso e
    // não tem o que fazer com a informação. Então o detalhe cru vai para o log do
    // servidor (onde serve para diagnóstico) e para a tela vai uma frase do
    // domínio do operador.
    const detail = typeof payload.detail === "string" ? payload.detail.trim() : "";
    if (detail) {
      console.warn(`[quorum] ${response.status} card ${cardId}: ${detail}`);
    }
    throw new QuorumRemoteError(mensagemParaOperador(response.status), response.status);
  }

  return payload as unknown as QuorumStatus;
}
