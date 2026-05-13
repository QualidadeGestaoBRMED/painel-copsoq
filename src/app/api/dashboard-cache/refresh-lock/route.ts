import { NextResponse } from "next/server";

import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { claimDashboardCacheRefresh } from "@/src/data/dashboard-cache.data";

// Endpoint pequeno usado pelo client antes de iniciar a sincronização pesada com Pipefy.
// Ele garante que múltiplas abas não façam o mesmo trabalho ao mesmo tempo.
export const POST = withAuthenticatedRoute(async () => {
  try {
    const claimed = await claimDashboardCacheRefresh();
    return NextResponse.json({ claimed });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao reservar atualização do dashboard.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
});
