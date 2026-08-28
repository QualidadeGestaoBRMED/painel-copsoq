import { NextResponse } from "next/server";

import {
  QUORUM_POLITICA_DEFAULT,
  QUORUM_VISTA_DEFAULT,
  resolvePolitica,
  resolveVista,
} from "@/src/core/constants/quorum.constants";
import { fetchQuorumStatus, QuorumRemoteError } from "@/src/core/repositories/quorum-remote.repository";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { checkRateLimit } from "@/src/lib/rate-limit";

function parseCardId(value: string | null) {
  const cardId = String(value ?? "").trim();
  return /^\d+$/.test(cardId) ? cardId : null;
}

// Consulta de simulação de quórum. O client passa aliases amigáveis
// (vista=setor|ghe|geral, politica=padrao|hibrida); aqui traduzimos para os
// parâmetros crus da API externa. Query vazia cai no default (setor/padrao).
export const GET = withAuthenticatedRoute(async (req, { email }) => {
  // Espelha o limite da API externa (30/min) para não estourá-lo por IP lá.
  const rate = checkRateLimit(`quorum:${email}`, { windowMs: 60_000, max: 30 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Muitas consultas de quórum. Aguarde um instante." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const url = new URL(req.url);
  const cardId = parseCardId(url.searchParams.get("cardId"));
  if (!cardId) {
    return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  }

  const vistaAlias = url.searchParams.get("vista") ?? QUORUM_VISTA_DEFAULT;
  const politicaAlias = url.searchParams.get("politica") ?? QUORUM_POLITICA_DEFAULT;
  const agrupamento = resolveVista(vistaAlias);
  const politica = resolvePolitica(politicaAlias);
  if (!agrupamento) {
    return NextResponse.json(
      { error: `Vista inválida: "${vistaAlias}". Use setor, ghe ou geral.` },
      { status: 400 },
    );
  }
  if (!politica) {
    return NextResponse.json(
      { error: `Política inválida: "${politicaAlias}". Use padrao ou hibrida.` },
      { status: 400 },
    );
  }

  try {
    const data = await fetchQuorumStatus(cardId, { agrupamento, politica });
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof QuorumRemoteError) {
      // 401/500 da API externa são falha de configuração nossa. Os demais status
      // já chegam aqui com mensagem apresentável: o repositório traduz o `detail`
      // técnico da API externa antes de lançar.
      const status = error.status === 401 || error.status === 500 ? 502 : error.status;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Falha ao consultar o quórum." }, { status: 502 });
  }
});
