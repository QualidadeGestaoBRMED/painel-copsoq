import { NextResponse } from "next/server";

import {
  QUERY_CARD_HISTORY,
  QUERY_DETAILS,
  QUERY_DISCOVERY,
  QUERY_HEALTH,
  QUERY_PIPE_PHASES,
} from "@/src/core/constants/pipefy.constants";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { checkRateLimit } from "@/src/lib/rate-limit";
import { runPipefyQuery } from "@/src/data/pipefy.data";

type PipefyBody = {
  query?: string;
  variables?: Record<string, unknown>;
};

// O proxy roda com o PIPEFY_TOKEN do servidor, que tem poder de escrita na
// conta inteira. Só as queries nomeadas que o front realmente usa podem
// passar — comparação por string exata, sem parsing: qualquer variação
// (mutation, campo extra, whitespace) é recusada.
const ALLOWED_QUERIES = new Set([
  QUERY_CARD_HISTORY,
  QUERY_DETAILS,
  QUERY_DISCOVERY,
  QUERY_HEALTH,
  QUERY_PIPE_PHASES,
]);

// Teto generoso: a sincronização legítima dispara dezenas de queries em rajada,
// mas nenhum uso real passa disso por minuto.
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 240;

function operationName(query: string) {
  return query.match(/\b(?:query|mutation)\s+([A-Za-z0-9_]+)/)?.[1] ?? "anonymous";
}

export const POST = withAuthenticatedRoute(async (req, { email }) => {
  const rate = checkRateLimit(`pipefy:${email}`, { windowMs: RATE_LIMIT_WINDOW_MS, max: RATE_LIMIT_MAX });
  if (!rate.allowed) {
    return NextResponse.json(
      { errors: [{ message: "Muitas requisições. Aguarde um instante." }] },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: PipefyBody;
  try {
    body = (await req.json()) as PipefyBody;
  } catch {
    return NextResponse.json({ errors: [{ message: "Payload JSON inválido." }] }, { status: 400 });
  }

  if (!body.query || typeof body.query !== "string") {
    return NextResponse.json({ errors: [{ message: "Campo 'query' é obrigatório." }] }, { status: 400 });
  }

  if (!ALLOWED_QUERIES.has(body.query)) {
    console.warn(`[pipefy] query recusada de ${email}: ${operationName(body.query)}`);
    return NextResponse.json(
      { errors: [{ message: "Operação não permitida por este proxy." }] },
      { status: 403 },
    );
  }

  const label = operationName(body.query);
  const startedAt = Date.now();
  console.log(`[pipefy] ${label} start`, body.variables ?? {});
  const result = await runPipefyQuery(body.query, body.variables);
  console.log(`[pipefy] ${label} done status=${result.status} ms=${Date.now() - startedAt}`);
  return NextResponse.json(result.payload, { status: result.status });
});
