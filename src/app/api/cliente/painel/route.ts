import { NextResponse } from "next/server";

import { buildClientePainel, listClienteGrupos } from "@/src/core/services/cliente-painel.service";
import { readDashboardCache } from "@/src/data/dashboard-cache.data";
import { withAuthenticatedRoute } from "@/src/lib/api-route";

// Painel do cliente: devolve só a visão do grupo pedido, já recortada no
// servidor — o navegador do cliente nunca recebe o snapshot interno.
//
// MVP: o grupo vem da query (`?grupo=`) e a rota ainda exige a sessão interna.
// Com o login do cliente, o grupo passa a sair da sessão e a query deixa de
// existir; sem `grupo`, a rota lista os grupos para a pré-visualização interna.
export const GET = withAuthenticatedRoute(async (req) => {
  try {
    const cache = await readDashboardCache();
    if (!cache) return NextResponse.json({ error: "Snapshot do painel indisponível." }, { status: 503 });

    const grupo = new URL(req.url).searchParams.get("grupo")?.trim();
    const grupos = listClienteGrupos(cache.rows);
    if (!grupo) return NextResponse.json({ grupos });

    if (!grupos.includes(grupo)) {
      return NextResponse.json({ error: "Grupo não encontrado." }, { status: 404 });
    }

    const painel = buildClientePainel({
      rows: cache.rows,
      pesquisaItems: cache.pesquisaSnapshot?.items ?? [],
      grupo,
      atualizadoEm: cache.updatedAt,
    });
    return NextResponse.json({ painel });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao montar o painel do cliente.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
});
