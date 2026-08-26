import { NextResponse } from "next/server";

import { getParticipante, updateParticipante } from "@/src/core/repositories/participante-remote.repository";
import { selectUltimaModificacaoParticipante } from "@/src/data/reenvio-security.data";
import { validateParticipantePatch } from "@/src/core/services/participante-form.service";
import { auth } from "@/auth";
import { isNr1Operator } from "@/src/lib/nr1-access";
import {
  parseAvaliacaoId,
  parseParticipanteId,
  participanteErrorResponse,
  rateLimited,
  registrarAuditParticipante,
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
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para ver os dados completos." }, { status: 403 });
  }

  const limited = rateLimited("consultar", email, 30);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });
  if (!avaliacaoId) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });

  try {
    // A trilha é nossa, não da API COPSOQ, então vem junto na mesma resposta em
    // vez de custar uma segunda requisição — este GET já é feito exatamente
    // quando o operador abre um participante.
    const participante = await getParticipante(avaliacaoId, participanteId);
    const ultimaModificacao = await selectUltimaModificacaoParticipante(participanteId).catch(
      (error) => {
        // Trilha indisponível não impede ver o participante.
        console.error(`[participantes] falha ao ler auditoria participante=${participanteId}`, error);
        return null;
      },
    );
    return NextResponse.json({ participante, ultimaModificacao });
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao consultar o participante.");
  }
}

type PatchBody = {
  name?: string;
  // null aqui é intencional: apaga o contato.
  email?: string | null;
  phone?: string | null;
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
  if (!isNr1Operator(email)) {
    return NextResponse.json({ error: "Sem permissão para editar participantes." }, { status: 403 });
  }

  const limited = rateLimited("editar", email, 20);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  // A API externa edita por participante e não pede a avaliação, mas a trilha de
  // auditoria precisa amarrar a alteração ao card da pesquisa — é por card que se
  // pergunta "quem mexeu nisso". Daí o cardId ser exigido aqui, como no GET.
  const avaliacaoId = parseAvaliacaoId(new URL(req.url).searchParams.get("cardId"));
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });
  if (!avaliacaoId) return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });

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
    const participante = await updateParticipante(participanteId, payload, email);
    console.log(
      `[participantes] editado por ${email} participante=${participanteId} campos=${Object.keys(payload).join(",")}`,
    );
    await registrarAuditParticipante({
      email,
      cardId: avaliacaoId,
      participanteId,
      outcome: "participante_editado",
    });
    return NextResponse.json(participante);
  } catch (error) {
    return participanteErrorResponse(error, "Falha ao salvar o participante.");
  }
}

// Os três estados por campo do contrato do PATCH:
//   ausente → preserva · valor → grava · null → apaga (só email e phone)
//
// Por isso o `null` de contato precisa ATRAVESSAR: antes esta função o descartava
// junto com o undefined, e não havia como apagar um telefone pelo painel. Nos
// demais campos null continua sendo descartado, porque lá apagar não existe.
//
// String vazia nunca é repassada: a API responde 422 dizendo para usar null, e
// mandar `""` só gastaria uma ida e volta para receber esse erro.
function sanitizePatch(body: PatchBody): ParticipanteInput {
  const payload: ParticipanteInput = {};
  const texts: Array<"name" | "document" | "sector" | "role"> = ["name", "document", "sector", "role"];
  for (const field of texts) {
    const value = body[field];
    if (value === undefined || value === null) continue;
    const trimmed = String(value).trim();
    if (trimmed) payload[field] = trimmed;
  }

  const contatos: Array<"email" | "phone"> = ["email", "phone"];
  for (const field of contatos) {
    const value = body[field];
    if (value === undefined) continue;
    if (value === null) {
      payload[field] = null;
      continue;
    }
    const trimmed = String(value).trim();
    if (trimmed) payload[field] = trimmed;
  }
  // `ghe` é descartado de propósito: nesta primeira versão o GHE não é editável.
  // Ele é o agrupamento em que o quórum é medido, então mover uma pessoa altera a
  // meta mínima de dois grupos de uma vez — e de alguém que já respondeu, remexe
  // um número já apurado. O formulário abre o campo em somente-leitura, e aqui a
  // chave é ignorada mesmo se chegar, porque a tela não pode ser a única barreira.
  // Criar participante (POST /api/participantes) continua aceitando o GHE.
  if (Array.isArray(body.channels)) {
    payload.channels = body.channels.filter(
      (canal): canal is ParticipanteCanal => canal === "email" || canal === "whatsapp",
    );
  }
  return payload;
}
