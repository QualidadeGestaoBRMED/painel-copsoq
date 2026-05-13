import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { runPipefyQuery } from "@/src/data/pipefy.data";

type PipefyBody = {
  query?: string;
  variables?: Record<string, unknown>;
};

function operationName(query: string) {
  return query.match(/\b(?:query|mutation)\s+([A-Za-z0-9_]+)/)?.[1] ?? "anonymous";
}

export const POST = withAuthenticatedRoute(async (req) => {
  let body: PipefyBody;
  try {
    body = (await req.json()) as PipefyBody;
  } catch {
    return NextResponse.json({ errors: [{ message: "Payload JSON inválido." }] }, { status: 400 });
  }

  if (!body.query || typeof body.query !== "string") {
    return NextResponse.json({ errors: [{ message: "Campo 'query' é obrigatório." }] }, { status: 400 });
  }

  const label = operationName(body.query);
  const startedAt = Date.now();
  console.log(`[pipefy] ${label} start`, body.variables ?? {});
  const result = await runPipefyQuery(body.query, body.variables);
  console.log(`[pipefy] ${label} done status=${result.status} ms=${Date.now() - startedAt}`);
  return NextResponse.json(result.payload, { status: result.status });
});
