import { NextResponse } from "next/server";

import {
  createParticipante,
  listParticipantes,
} from "@/src/core/repositories/participante-remote.repository";
import {
  canaisDeContato,
  EMPTY_PARTICIPANTE_FORM,
  inferModalidade,
  isGheValido,
  normalizeGhe,
  validateParticipanteForm,
} from "@/src/core/services/participante-form.service";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { isNr1Operator } from "@/src/lib/nr1-access";
import {
  parseAvaliacaoId,
  participanteErrorResponse,
  rateLimited,
  registrarAuditParticipante,
  readJsonBody,
} from "@/src/lib/participantes-route";
import type { ParticipanteInput } from "@/src/types/participante";

// BFF do CRUD de participantes: a chave da API COPSOQ nunca sai do servidor.
// `cardId` aqui é o card da pesquisa COPSOQ (= avaliacao_id da API).

// Listagem: mascarada pela própria API (previews de e-mail/telefone/documento),
// então qualquer conta autenticada do painel pode ver. `podeGerenciar` diz à
// tela se ela deve oferecer criar/editar/desativar.
export const GET = withAuthenticatedRoute(async (req, { email }) => {
  const limited = rateLimited("listar", email, 30);
  if (limited) return limited;

  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!avaliacaoId) {
    return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  }

  try {
    const participantes = await listParticipantes(avaliacaoId);
    return NextResponse.json({
      participantes,
      // A API não expõe a modalidade da campanha; inferimos pelo
      // identifier_type de quem já está cadastrado (§6 do contrato).
      modalidade: inferModalidade(participantes),
      podeGerenciar: isNr1Operator(email),
    });
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao listar participantes.");
  }
});

type CreateBody = {
  cardId?: string;
  name?: string;
  email?: string;
  phone?: string;
  document?: string;
  ghe?: string | number;
  sector?: string;
  role?: string;
};

// Criar não convida: só cadastra, sem disparar e-mail nem WhatsApp.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para cadastrar participantes." }, { status: 403 });
  }

  const limited = rateLimited("criar", email, 20);
  if (limited) return limited;

  const body = await readJsonBody<CreateBody>(req);
  if (!body) return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });

  const avaliacaoId = parseAvaliacaoId(body.cardId);
  if (!avaliacaoId) {
    return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  }

  const payload = sanitizeInput(body);
  // Revalida no servidor com as mesmas regras da tela (canal obrigatório,
  // E.164, canais válidos) — o formulário não é a única barreira.
  const fieldErrors = validateParticipanteForm(
    {
      name: payload.name ?? "",
      email: payload.email ?? "",
      phone: payload.phone ?? "",
      document: payload.document ?? "",
      ghe: payload.ghe === undefined ? "" : String(payload.ghe),
      sector: payload.sector ?? "",
      role: payload.role ?? "",
    },
    { mode: "create" },
  );
  if (fieldErrors.length) {
    return NextResponse.json({ error: "Verifique os campos destacados.", fieldErrors }, { status: 422 });
  }

  try {
    // O e-mail vai junto para a trilha da API gravar a pessoa, não a chave.
    const participante = await createParticipante(avaliacaoId, payload, email);
    console.log(`[participantes] criado por ${email} card=${avaliacaoId} participante=${participante.id}`);
    await registrarAuditParticipante({
      email,
      cardId: avaliacaoId,
      participanteId: participante.id,
      outcome: "participante_criado",
    });
    return NextResponse.json(participante, { status: 201 });
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao cadastrar o participante.");
  }
});

// Só os campos do contrato atravessam — nada de repassar o body cru para a API.
function sanitizeInput(body: CreateBody): ParticipanteInput {
  const text = (value: unknown) => {
    const trimmedValue = String(value ?? "").trim();
    return trimmedValue || undefined;
  };
  const ghe = normalizeGhe(String(body.ghe ?? ""));
  // `channels` do body é ignorado: canal é consequência do contato, e derivar aqui
  // com a mesma regra da tela impede que um cliente grave canal sem o contato dele.
  const channels = canaisDeContato({
    ...EMPTY_PARTICIPANTE_FORM,
    email: String(body.email ?? ""),
    phone: String(body.phone ?? ""),
  });

  return {
    name: text(body.name),
    email: text(body.email),
    phone: text(body.phone),
    document: text(body.document),
    ghe: isGheValido(ghe) ? ghe : undefined,
    sector: text(body.sector),
    role: text(body.role),
    channels: channels.length ? channels : undefined,
  };
}
