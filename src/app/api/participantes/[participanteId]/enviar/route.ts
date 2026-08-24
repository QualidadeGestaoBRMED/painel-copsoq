import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { enviarConvite } from "@/src/core/repositories/participante-remote.repository";
import { PARTICIPANTE_CANAIS } from "@/src/core/services/participante-form.service";
import { isNr1Operator } from "@/src/lib/nr1-access";
import {
  parseAvaliacaoId,
  parseParticipanteId,
  participanteErrorResponse,
  rateLimited,
  registrarAuditParticipante,
} from "@/src/lib/participantes-route";
import type { ParticipanteCanal } from "@/src/types/participante";

// Envio do convite de um participante, nos canais que o operador escolheu. É
// disparo real e não tem desfazer, então a tela confirma antes de chegar aqui.
//
// Diferente do reenvio em lote (/api/reenvio), que é por card e decide os
// destinatários pela elegibilidade da API. Aqui o alvo é uma pessoa e o canal é
// escolha explícita — o operador pode querer só WhatsApp de quem não lê e-mail.
type RouteContext = { params: Promise<{ participanteId: string }> };

type EnviarBody = { cardId?: string; channels?: unknown };

export async function POST(req: Request, ctx: RouteContext) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para enviar convites." }, { status: 403 });
  }

  // Limite mais apertado que o das outras rotas: cada chamada aqui manda e-mail ou
  // WhatsApp de verdade para alguém, e clique repetido vira spam no destinatário.
  const limited = rateLimited("enviar", email, 10);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });

  let body: EnviarBody | null = null;
  try {
    body = (await req.json()) as EnviarBody;
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  const channels = Array.isArray(body?.channels)
    ? body.channels.filter((canal): canal is ParticipanteCanal =>
        PARTICIPANTE_CANAIS.includes(canal as ParticipanteCanal),
      )
    : [];
  if (!channels.length) {
    return NextResponse.json({ error: "Escolha pelo menos um canal para o envio." }, { status: 400 });
  }

  const cardId = parseAvaliacaoId(body?.cardId);

  try {
    const resultado = await enviarConvite(participanteId, channels);
    console.log(
      `[participantes] convite enviado por ${email} participante=${participanteId} canais=${channels.join(",")}`,
    );
    // Sem cardId a auditoria fica de fora, mas o envio já aconteceu: derrubar a
    // resposta faria o operador disparar de novo para a mesma pessoa.
    if (cardId) {
      await registrarAuditParticipante({
        email,
        cardId,
        participanteId,
        outcome: "participante_convite_enviado",
      });
    }
    return NextResponse.json(resultado);
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao enviar o convite.");
  }
}
