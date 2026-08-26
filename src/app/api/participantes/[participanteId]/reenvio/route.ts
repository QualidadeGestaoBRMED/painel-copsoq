import { NextResponse } from "next/server";

import { auth } from "@/auth";
import {
  dispararReenvioParticipante,
  fetchReenvioElegibilidadeParticipante,
  ReenvioRemoteError,
} from "@/src/core/repositories/reenvio-remote.repository";
import { PARTICIPANTE_CANAIS } from "@/src/core/services/participante-form.service";
import { isNr1Operator } from "@/src/lib/nr1-access";
import {
  parseAvaliacaoId,
  parseParticipanteId,
  rateLimited,
  registrarAuditParticipante,
} from "@/src/lib/participantes-route";
import type { ParticipanteCanal } from "@/src/types/participante";

// Elegibilidade de reenvio de UMA pessoa:
// `GET /api/v2/participantes/{avaliacao_id}/reenvio?participant_id=`. A mesma rota
// do lote, recortada — nada de contrato novo.
//
// `?channel=` restringe o disparo a um canal só, e é o que permitiu este endpoint
// virar o disparo do painel: o operador escolhe canal, e agora a rota publicada
// aceita a escolha. Omitir o canal mantém "todos os habilitados", que é o que o
// painel manda quando nada foi desmarcado.
//
// Rota própria, e não um parâmetro em /api/reenvio, porque as garantias do lote
// não valem aqui e misturá-las seria aplicar uma na outra por descuido:
//
//  1. **Sem cooldown.** O lote tem trava por card de 20s e limite de 5/min, para
//     um clique duplo não disparar duas vezes para centenas de pessoas. O
//     individual não fica bloqueado por tempo — é o que o contrato garante — e
//     disparar individuais não consome nem adia o cooldown do lote.
//  2. **Sem consulta ao Pipefy.** O lote confirma o card lá para alimentar a
//     auditoria com título e fase. Aqui o sujeito é o participante, e a API já
//     valida o vínculo dele com a avaliação: um round trip a mais só atrasaria o
//     clique.
//
// O limite de 10/min abaixo é nosso, não o cooldown da API: cada chamada manda
// mensagem de verdade para alguém, e botão travado em loop vira spam no
// destinatário. Para um humano clicando, 10/min não encosta.
type RouteContext = { params: Promise<{ participanteId: string }> };

async function autorizar() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return { erro: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  if (!isNr1Operator(email)) {
    return { erro: NextResponse.json({ error: "Sem permissão para reenviar a pesquisa." }, { status: 403 }) };
  }
  return { email };
}

// Os códigos do individual são de referência, não de configuração — e cada um
// pede uma reação diferente da tela, então nenhum deles vira 502 genérico:
//
//  404 → o id não existe nesta avaliação. A lista do painel está velha.
//  409 → já respondeu ou está desativado. Não é retentável; a linha mudou.
//  422 → o id não é UUID. Erro nosso, não do operador.
function parseCanal(value: unknown): ParticipanteCanal | null {
  const canal = String(value ?? "").trim();
  return PARTICIPANTE_CANAIS.includes(canal as ParticipanteCanal) ? (canal as ParticipanteCanal) : null;
}

function reenvioErrorResponse(error: unknown, fallback: string) {
  if (error instanceof ReenvioRemoteError) {
    if (error.status === 404) {
      return NextResponse.json(
        { error: "Participante não encontrado nesta pesquisa. Recarregue a lista.", recarregar: true },
        { status: 404 },
      );
    }
    if (error.status === 409) {
      return NextResponse.json({ error: error.message, recarregar: true }, { status: 409 });
    }
    if (error.status === 422) {
      // O 422 daqui tem duas naturezas. Canal não habilitado é informação de
      // operador — a mensagem da API já nomeia quais estão habilitados, e o painel
      // repassa. Qualquer outro 422 é erro nosso de montagem (id fora de UUID,
      // `channel` sem `participant_id`) e não tem o que o operador fazer com ele.
      if (/canal/i.test(error.message)) {
        return NextResponse.json({ error: error.message, recarregar: true }, { status: 422 });
      }
      console.error(`[reenvio-individual] requisição rejeitada pela API: ${error.message}`);
      return NextResponse.json({ error: "Referência inválida do participante." }, { status: 500 });
    }
    // 401/500 da API são configuração nossa: não vazar detalhe para a tela.
    const status = error.status === 401 || error.status === 500 ? 502 : error.status;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json({ error: fallback }, { status: 502 });
}

// Consulta pura: diz se esta pessoa pode receber, e o motivo quando não pode. Na
// recusa a `descricao` é da pessoa ("Este participante já respondeu à pesquisa."),
// então vai para a tela como veio — é texto de operador.
export async function GET(req: Request, ctx: RouteContext) {
  const { email, erro } = await autorizar();
  if (erro) return erro;

  const limited = rateLimited("reenvio-consulta", email, 30);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });

  const url = new URL(req.url);
  const cardId = parseAvaliacaoId(url.searchParams.get("cardId"));
  if (!cardId) return NextResponse.json({ error: "Informe o card da pesquisa." }, { status: 400 });

  // Canal na consulta é opcional: sem ele a resposta é a elegibilidade da pessoa
  // (respondeu, foi desativada). Com ele, a de mandar por aquele canal.
  const canal = parseCanal(url.searchParams.get("canal"));

  try {
    return NextResponse.json(await fetchReenvioElegibilidadeParticipante(cardId, participanteId, canal));
  } catch (error) {
    return reenvioErrorResponse(error, "Falha ao consultar o reenvio deste participante.");
  }
}

export async function POST(req: Request, ctx: RouteContext) {
  const { email, erro } = await autorizar();
  if (erro) return erro;

  const limited = rateLimited("reenvio-individual", email, 10);
  if (limited) return limited;

  const participanteId = parseParticipanteId((await ctx.params).participanteId);
  if (!participanteId) return NextResponse.json({ error: "Participante inválido." }, { status: 400 });

  let body: { cardId?: string; canal?: string } = {};
  try {
    body = (await req.json()) as { cardId?: string; canal?: string };
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  const cardId = parseAvaliacaoId(body.cardId);
  if (!cardId) return NextResponse.json({ error: "Informe o card da pesquisa." }, { status: 400 });

  // Canal ausente = todos os habilitados, que é o padrão da API. Valor fora do
  // enum é descartado em vez de repassado: a API responderia 422 com a mensagem de
  // canal não habilitado, o que faria um erro nosso parecer problema do cadastro.
  const canal = parseCanal(body.canal);

  try {
    const resultado = await dispararReenvioParticipante(cardId, participanteId, { canal, operatorEmail: email });
    console.log(
      `[reenvio-individual] disparado por ${email} card=${cardId} participante=${participanteId} canal=${canal ?? "todos"} enviados=${resultado.enviados_para}`,
    );
    // A auditoria vem depois do disparo e nunca derruba a resposta: a mensagem já
    // saiu, e um erro aqui faria o operador disparar de novo para a mesma pessoa.
    await registrarAuditParticipante({
      email,
      cardId,
      participanteId,
      outcome: "participante_reenvio_individual",
    });
    return NextResponse.json(resultado);
  } catch (error) {
    return reenvioErrorResponse(error, "Falha ao reenviar a pesquisa para este participante.");
  }
}
