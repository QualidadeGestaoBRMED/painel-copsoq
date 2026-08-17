import { NextResponse } from "next/server";

import { getParticipante, updateParticipante } from "@/src/core/repositories/participante-remote.repository";
import { validateParticipantePatch } from "@/src/core/services/participante-form.service";
import { auth } from "@/auth";
import { canManageParticipantes } from "@/src/lib/participantes-access";
import {
  parseAvaliacaoId,
  parseParticipanteId,
  participanteErrorResponse,
  rateLimited,
  readJsonBody,
} from "@/src/lib/participantes-route";
import type { ParticipanteCanal, ParticipanteInput } from "@/src/types/participante";

// Rotas por participante. Não usam `withAuthenticatedRoute` porque precisam do
// segundo argumento de contexto do App Router (params da rota dinâmica).
type RouteContext = { params: Promise<{ participanteId: string }> };

async function requireEmail() {
  const session = await auth();
  return session?.user?.email ?? null;
}

// Dados completos (sem máscara) de uma pessoa — é o que alimenta o formulário
// de edição. Exige allowlist: aqui saem CPF, e-mail e telefone reais, ao
// contrário da listagem.
export async function GET(req: Request, ctx: RouteContext) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!canManageParticipantes(email)) {
    return NextResponse.json({ error: "Sem permissão para ver os dados completos." }, { status: 403 });
  }

  const limited = rateLimited("consultar", email, 30);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });
  if (!avaliacaoId) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });

  try {
    const participante = await getParticipante(avaliacaoId, participanteId);
    return NextResponse.json(participante);
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao consultar o participante.");
  }
}

type PatchBody = {
  name?: string;
  email?: string;
  phone?: string;
  document?: string;
  ghe?: number | string;
  sector?: string;
  role?: string;
  channels?: ParticipanteCanal[];
};

// Edição parcial: repassa só as chaves presentes no body. Campo ausente
// preserva o valor atual na API — e não existe como limpar por aqui.
export async function PATCH(req: Request, ctx: RouteContext) {
  const email = await requireEmail();
  if (!email) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (!canManageParticipantes(email)) {
    return NextResponse.json({ error: "Sem permissão para editar participantes." }, { status: 403 });
  }

  const limited = rateLimited("editar", email, 20);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });

  const body = await readJsonBody<PatchBody>(req);
  if (!body) return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });

  const payload = sanitizePatch(body);
  if (!Object.keys(payload).length) {
    return NextResponse.json({ error: "Nenhuma alteração para salvar." }, { status: 400 });
  }

  const fieldErrors = validateParticipantePatch(payload);
  if (fieldErrors.length) {
    return NextResponse.json({ error: "Verifique os campos destacados.", fieldErrors }, { status: 422 });
  }

  try {
    const participante = await updateParticipante(participanteId, payload);
    console.log(
      `[participantes] editado por ${email} participante=${participanteId} campos=${Object.keys(payload).join(",")}`,
    );
    return NextResponse.json(participante);
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao salvar o participante.");
  }
}

// Só copia as chaves realmente presentes: `undefined` e `null` significam
// "não mexer", e é assim que precisa chegar na API.
function sanitizePatch(body: PatchBody): ParticipanteInput {
  const payload: ParticipanteInput = {};
  const texts: Array<"name" | "email" | "phone" | "document" | "sector" | "role"> = [
    "name",
    "email",
    "phone",
    "document",
    "sector",
    "role",
  ];
  for (const field of texts) {
    const value = body[field];
    if (value === undefined || value === null) continue;
    payload[field] = String(value).trim();
  }
  const ghe = String(body.ghe ?? "").trim();
  if (/^\d+$/.test(ghe)) payload.ghe = Number(ghe);
  if (Array.isArray(body.channels)) {
    payload.channels = body.channels.filter(
      (canal): canal is ParticipanteCanal => canal === "email" || canal === "whatsapp",
    );
  }
  return payload;
}
