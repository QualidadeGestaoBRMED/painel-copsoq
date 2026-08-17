import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import {
  readDashboardCache,
  readDashboardCacheUpdatedAt,
  type DashboardCachePayload,
  writeDashboardCache,
} from "@/src/data/dashboard-cache.data";

// Entrega ao front a última fotografia do dashboard sem consultar o Pipefy.
// `?meta=1` devolve só o carimbo de tempo: é o que a tela usa para decidir se
// precisa rebaixar os ~5 MB do snapshot de novo depois de trocar de rota.
export const GET = withAuthenticatedRoute(async (req) => {
  try {
    if (new URL(req.url).searchParams.get("meta") === "1") {
      const updatedAt = await readDashboardCacheUpdatedAt();
      return NextResponse.json({ updatedAt });
    }
    const cache = await readDashboardCache();
    return NextResponse.json({ hit: Boolean(cache), cache });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao carregar cache do dashboard.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
});

// Grava uma fotografia nova depois que o client conclui a sincronização com o Pipefy.
export const POST = withAuthenticatedRoute(async (req) => {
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
});
