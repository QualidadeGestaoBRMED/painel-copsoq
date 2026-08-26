import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { desativarParticipante } from "@/src/core/repositories/participante-remote.repository";
import { isNr1Operator } from "@/src/lib/nr1-access";
import {
  parseParticipanteId,
  participanteErrorResponse,
  rateLimited,
  registrarAuditParticipante,
} from "@/src/lib/participantes-route";

// Desativação é definitiva: tira a pessoa da campanha (não responde mais, não
// recebe disparo, sai do quórum) e **não existe endpoint de reativar**. A tela
// pede confirmação explícita antes de chegar aqui.
//
// Idempotente na API: repetir em quem já está desativado devolve 200 com o
// `deactivated_at` original — não tratamos como erro.
type RouteContext = { params: Promise<{ participanteId: string }> };

export async function POST(_req: Request, ctx: RouteContext) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para desativar participantes." }, { status: 403 });
  }

  const limited = rateLimited("desativar", email, 20);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });

  try {
    const resultado = await desativarParticipante(participanteId, email);
    console.log(`[participantes] desativado por ${email} participante=${participanteId}`);
    // O card vem na própria resposta (`avaliacao_id`), então esta rota não precisa
    // exigir cardId de quem chama — ao contrário do PATCH, onde a API externa não
    // devolve a avaliação.
    await registrarAuditParticipante({
      email,
      cardId: String(resultado.avaliacao_id),
      participanteId,
      outcome: "participante_desativado",
    });
    return NextResponse.json(resultado);
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao desativar o participante.");
  }
}
