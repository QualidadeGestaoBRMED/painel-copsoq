import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { runPipefyQuery } from "@/src/data/pipefy.data";

type PipefyBody = {
  query?: string;
  variables?: Record<string, unknown>;
};

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ errors: [{ message: "Não autenticado." }] }, { status: 401 });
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

  const result = await runPipefyQuery(body.query, body.variables);
  return NextResponse.json(result.payload, { status: result.status });
}
