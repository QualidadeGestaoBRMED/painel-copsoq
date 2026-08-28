import { NextResponse } from "next/server";

import { selectHistoricoDoCard } from "@/src/data/reenvio-security.data";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { isNr1Operator } from "@/src/lib/nr1-access";
import { checkRateLimit } from "@/src/lib/rate-limit";

// Histórico do painel para um card: reenvios em lote e alterações de cadastro na
// mesma linha do tempo. Lê só a nossa trilha (`reenvio_audit`) — não passa pela
// API COPSOQ nem pelo Pipefy, então responde mesmo quando as duas estão fora.
//
// Fica na allowlist, e não em "qualquer conta autenticada" como a listagem
// mascarada de participantes: a trilha diz quem disparou o quê e para quantas
// pessoas, o que é dado sobre os operadores, não sobre a pesquisa.

// A tela mostra uma janela, não o arquivo inteiro: card antigo e movimentado
// acumula trilha, e a resposta avisa quando cortou em vez de deixar parecer que
// aquilo é tudo o que existe.
const LIMITE_EVENTOS = 100;

export const GET = withAuthenticatedRoute(async (req, { email }) => {
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para ver o histórico." }, { status: 403 });
  }

  const rate = checkRateLimit(`historico:${email}`, { windowMs: 60_000, max: 30 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Muitas consultas ao histórico. Aguarde um instante." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const cardId = String(new URL(req.url).searchParams.get("cardId") ?? "").trim();
  if (!/^\d+$/.test(cardId)) {
    return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  }

  try {
    const { eventos, truncado } = await selectHistoricoDoCard(cardId, { limit: LIMITE_EVENTOS });
    return NextResponse.json({ eventos, truncado, limite: LIMITE_EVENTOS });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao ler o histórico.";
    console.error(`[historico] card=${cardId} ${message}`);
    // A mensagem do banco não vai para a tela: pode citar tabela e coluna.
    return NextResponse.json({ error: "Falha ao ler o histórico do painel." }, { status: 502 });
  }
});
