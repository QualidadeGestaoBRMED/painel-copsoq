import { NextResponse } from "next/server";

import { buildClientePainel, listClienteGrupos } from "@/src/core/services/cliente-painel.service";
import {
  readDashboardCache,
  readDashboardCacheUpdatedAt,
  type PersistedDashboardCache,
} from "@/src/data/dashboard-cache.data";
import { withAuthenticatedRoute } from "@/src/lib/api-route";

// Snapshot em memória do processo, validado pelo carimbo `updated_at`: conferir o carimbo é uma
// consulta de bytes, reler o JSONB inteiro (vários MB) do Neon não. Só o cron/sync troca o
// carimbo, então a leitura pesada acontece uma vez por atualização e não por requisição.
type Memo = { cache: PersistedDashboardCache; grupos: string[] };
let memo: Memo | null = null;
// Requisições simultâneas com o carimbo novo esperam a mesma leitura.
let leitura: Promise<Memo | null> | null = null;

async function lerSnapshot(): Promise<Memo | null> {
  const updatedAt = await readDashboardCacheUpdatedAt();
  if (!updatedAt) return null;
  if (memo?.cache.updatedAt === updatedAt) return memo;
  leitura ??= readDashboardCache()
    .then((cache) => {
      if (!cache) return null;
      memo = { cache, grupos: listClienteGrupos(cache.rows) };
      return memo;
    })
    .finally(() => {
      leitura = null;
    });
  return leitura;
}

// Painel do cliente: devolve só a visão do grupo pedido, já recortada no
// servidor — o navegador do cliente nunca recebe o snapshot interno.
//
// MVP: o grupo vem da query (`?grupo=`) e a rota ainda exige a sessão interna.
// Com o login do cliente, o grupo passa a sair da sessão e a query deixa de
// existir. Sem `grupo`, devolve a lista de grupos e o painel do primeiro, para a
// pré-visualização interna abrir numa chamada só. `?meta=1` devolve só o carimbo
// do snapshot, que o navegador usa para saber se o painel que já tem ainda vale.
export const GET = withAuthenticatedRoute(async (req) => {
  try {
    const params = new URL(req.url).searchParams;
    if (params.get("meta") === "1") {
      return NextResponse.json({ atualizadoEm: await readDashboardCacheUpdatedAt() });
    }

    const snapshot = await lerSnapshot();
    if (!snapshot) return NextResponse.json({ error: "Snapshot do painel indisponível." }, { status: 503 });

    const { cache, grupos } = snapshot;
    const pedido = params.get("grupo")?.trim();
    const grupo = pedido || grupos[0];
    if (!grupo) return NextResponse.json({ grupos, painel: null });

    if (!grupos.includes(grupo)) {
      return NextResponse.json({ error: "Grupo não encontrado." }, { status: 404 });
    }

    const painel = buildClientePainel({
      rows: cache.rows,
      pesquisaItems: cache.pesquisaSnapshot?.items ?? [],
      grupo,
      atualizadoEm: cache.updatedAt,
    });
    return NextResponse.json({ grupos, painel });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao montar o painel do cliente.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
});
