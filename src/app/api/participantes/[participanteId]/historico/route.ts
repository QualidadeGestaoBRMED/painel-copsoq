import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { getParticipanteHistorico } from "@/src/core/repositories/participante-remote.repository";
import { isNr1Operator } from "@/src/lib/nr1-access";
import {
  parseAvaliacaoId,
  parseParticipanteId,
  participanteErrorResponse,
  rateLimited,
} from "@/src/lib/participantes-route";

// Histórico de UMA pessoa. Vem da API COPSOQ, não da nossa trilha
// (`reenvio_audit`): só ela conhece disparo automático, canal, provedor e o
// motivo de cada falha, e é ela que registra os eventos que não passaram pelo
// painel. A nossa trilha continua respondendo "quem mexeu por aqui" na linha de
// última modificação do formulário — são leituras diferentes, de propósito.
//
// Na allowlist como o GET unitário, e pelo mesmo motivo: o histórico diz quem
// pediu cada ação e pode trazer valores de cadastro no diff. A listagem
// mascarada é que é aberta a qualquer conta autenticada.
type RouteContext = { params: Promise<{ participanteId: string }> };

export async function GET(req: Request, ctx: RouteContext) {
  const session = await auth();
  const email = session?.user?.email ?? null;
  if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para ver o histórico." }, { status: 403 });
  }

  // Mesmo balde das outras leituras de participante: abrir o histórico é parte
  // do mesmo gesto de abrir a pessoa, e separar os limites deixaria os 30/min da
  // API serem estourados por duas rotas que somam.
  const limited = rateLimited("consultar", email, 30);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });
  if (!avaliacaoId) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });

  try {
    const historico = await getParticipanteHistorico(avaliacaoId, participanteId);
    // Sem paginação na API: ela devolve a linha do tempo inteira, e a tela
    // revela por partes ("Carregar eventos anteriores"). Mesma divisão de
    // trabalho da listagem, que também vem completa e é paginada no cliente.
    return NextResponse.json({ eventos: historico.events });
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao consultar o histórico do participante.");
  }
}
