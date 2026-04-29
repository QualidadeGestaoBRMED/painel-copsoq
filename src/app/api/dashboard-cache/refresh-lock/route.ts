import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { claimDashboardCacheRefresh } from "@/src/data/dashboard-cache.data";

// Endpoint pequeno usado pelo client antes de iniciar a sincronização pesada com Pipefy.
// Ele garante que múltiplas abas não façam o mesmo trabalho ao mesmo tempo.
export async function POST() {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const claimed = await claimDashboardCacheRefresh();
    return NextResponse.json({ claimed });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao reservar atualização do dashboard.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
