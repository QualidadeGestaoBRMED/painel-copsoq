import { NextResponse } from "next/server";

import { auth } from "@/auth";
import {
  readDashboardCache,
  type DashboardCachePayload,
  writeDashboardCache,
} from "@/src/data/dashboard-cache.data";

// Entrega ao front a última fotografia do dashboard sem consultar o Pipefy.
export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const cache = await readDashboardCache();
    return NextResponse.json({ hit: Boolean(cache), cache });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao carregar cache do dashboard.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Grava uma fotografia nova depois que o client conclui a sincronização com o Pipefy.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let payload: DashboardCachePayload;
  try {
    payload = (await req.json()) as DashboardCachePayload;
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  // Validação mínima para não salvar lixo no snapshot compartilhado do painel.
  if (!Array.isArray(payload?.rows) || !payload?.totals) {
    return NextResponse.json({ error: "Payload do dashboard inválido." }, { status: 400 });
  }

  try {
    await writeDashboardCache(payload);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao gravar cache do dashboard.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
