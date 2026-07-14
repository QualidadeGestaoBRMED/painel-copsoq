import { NextResponse } from "next/server";

import { fetchCardDetails } from "@/src/core/repositories/pipefy.repository";
import {
  dispararReenvio,
  fetchReenvioElegibilidade,
  ReenvioRemoteError,
} from "@/src/core/repositories/reenvio-remote.repository";
import { insertReenvioAudit } from "@/src/data/reenvio-security.data";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { checkRateLimit, tryAcquireLock } from "@/src/lib/rate-limit";
import { canAccessReenvio } from "@/src/lib/reenvio-access";

// Janela de exclusão mútua por card: nenhum segundo disparo para o mesmo
// cardId passa daqui enquanto a trava estiver ativa — não importa se veio do
// mesmo clique duplicado, de duas abas, ou de dois usuários autorizados
// diferentes confirmando ao mesmo tempo. Fica travado até expirar (não
// libera ao terminar): mesmo uma resposta rápida da API externa não abre
// margem para um segundo clique imediato reenviar de novo.
const REENVIO_LOCK_TTL_MS = 20_000;

function parseCardId(value: string | null) {
  const cardId = String(value ?? "").trim();
  return /^\d+$/.test(cardId) ? cardId : null;
}

function remoteErrorResponse(error: unknown, fallbackMessage: string) {
  if (error instanceof ReenvioRemoteError) {
    // 401/500 da API externa são falha de configuração nossa, não do usuário;
    // 404/429 já vêm com mensagem apresentável (ex.: "execute o webhook antes").
    const status = error.status === 401 || error.status === 500 ? 502 : error.status;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 502 });
}

// Consulta pura: elegibilidade + destinatários pendentes de um reenvio.
// Não dispara nada — usada pela tela para decidir se mostra "confirmar".
export const GET = withAuthenticatedRoute(async (req, { email }) => {
  if (!canAccessReenvio(email)) {
    return NextResponse.json({ error: "Sem permissão para o reenvio." }, { status: 403 });
  }

  const rate = checkRateLimit(`reenvio-consulta:${email}`, { windowMs: 60_000, max: 20 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Muitas consultas. Aguarde um instante." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const cardId = parseCardId(new URL(req.url).searchParams.get("cardId"));
  if (!cardId) {
    return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  }

  try {
    const elegibilidade = await fetchReenvioElegibilidade(cardId);
    if (!elegibilidade.elegivel) {
      return NextResponse.json({
        elegivel: false,
        nomeEmpresa: elegibilidade.nome_empresa,
        status: elegibilidade.status,
        descricao: elegibilidade.descricao,
      });
    }
    const destinatarios = elegibilidade.destinatarios ?? [];
    return NextResponse.json({
      elegivel: true,
      nomeEmpresa: elegibilidade.nome_empresa,
      // Deriva do tamanho real da lista em vez de repassar total_destinatarios
      // cru: nesse teste a API mandou os dois campos divergentes (total = 0,
      // lista com 1 pessoa) — a contagem exibida nunca pode contradizer a
      // lista que a tela mostra logo abaixo dela.
      totalDestinatarios: destinatarios.length,
      destinatarios,
      ultimoEnvioEm: elegibilidade.ultimo_envio_em,
    });
  } catch (error) {
    return remoteErrorResponse(error, "Falha ao consultar elegibilidade do reenvio.");
  }
});

type ReenvioBody = { cardId?: string };

// Dispara o reenvio de fato. Revalida tudo no servidor — permissão e a
// existência do card no Pipefy — sem confiar no que a tela mostrou. O e-mail
// de quem aciona vem da sessão autenticada (nunca do corpo da requisição) e
// é gravado na auditoria abaixo.
export const POST = withAuthenticatedRoute(async (req, { email }) => {
  if (!canAccessReenvio(email)) {
    console.warn(`[reenvio] acesso negado para ${email}`);
    return NextResponse.json({ error: "Sem permissão para o reenvio." }, { status: 403 });
  }

  const rate = checkRateLimit(`reenvio:${email}`, { windowMs: 60_000, max: 5 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Muitas solicitações. Aguarde um instante." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: ReenvioBody;
  try {
    body = (await req.json()) as ReenvioBody;
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  const cardId = parseCardId(body.cardId ?? null);
  if (!cardId) {
    return NextResponse.json({ error: "Informe um card id numérico." }, { status: 400 });
  }

  if (!tryAcquireLock(`reenvio-card:${cardId}`, REENVIO_LOCK_TTL_MS)) {
    return NextResponse.json(
      { error: "Já existe um reenvio em andamento (ou recém-concluído) para este card. Aguarde alguns segundos." },
      { status: 409 },
    );
  }

  // Defesa em profundidade: mesmo a API de reenvio validando por conta
  // própria, confirmamos no Pipefy que o card existe — título/fase alimentam
  // a auditoria e a tela de confirmação.
  let card;
  try {
    card = await fetchCardDetails(cardId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao consultar o card no Pipefy.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  if (!card) {
    await insertReenvioAudit({ email, cardId, outcome: "card_nao_encontrado_pipefy" });
    return NextResponse.json({ error: `Card ${cardId} não encontrado no Pipefy.` }, { status: 404 });
  }

  const cardPhase = card.current_phase?.name ?? null;

  try {
    const resultado = await dispararReenvio(cardId);
    const protocolo = await insertReenvioAudit({
      email,
      cardId,
      cardTitle: card.title,
      cardPhase,
      outcome: "solicitado",
      enviadosPara: resultado.enviados_para,
    });
    console.log(
      `[reenvio] disparado por ${email} card=${cardId} titulo="${card.title}" enviados=${resultado.enviados_para} protocolo=${protocolo}`,
    );
    return NextResponse.json({
      ok: true,
      protocolo,
      solicitadoPor: email,
      enviadosPara: resultado.enviados_para,
      enviadoEm: resultado.enviado_em,
      title: card.title,
      cardId,
    });
  } catch (error) {
    await insertReenvioAudit({ email, cardId, cardTitle: card.title, cardPhase, outcome: "erro_api_reenvio" });
    return remoteErrorResponse(error, "Falha ao disparar o reenvio.");
  }
});
