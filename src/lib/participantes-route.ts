import "server-only";

import { NextResponse } from "next/server";

import { ParticipanteRemoteError } from "@/src/core/repositories/participante-remote.repository";
import { isParticipanteId } from "@/src/core/services/participante-form.service";
import { insertParticipanteAudit } from "@/src/data/reenvio-security.data";
import { checkRateLimit } from "@/src/lib/rate-limit";
import type { ParticipanteAuditOutcome } from "@/src/types/participante";

// Peças comuns às rotas de participante: identificadores, rate limit espelhando
// o limite da API externa (30 req/min por rota) e tradução de erro.

export function parseAvaliacaoId(value: string | null | undefined): string | null {
  const id = String(value ?? "").trim();
  return /^\d+$/.test(id) ? id : null;
}

export function parseParticipanteId(value: string | null | undefined): string | null {
  const id = String(value ?? "").trim();
  return isParticipanteId(id) ? id : null;
}

export function rateLimited(scope: string, email: string, max: number) {
  const rate = checkRateLimit(`participantes:${scope}:${email}`, { windowMs: 60_000, max });
  if (rate.allowed) return null;
  return NextResponse.json(
    { error: "Muitas requisições em participantes. Aguarde um instante." },
    { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
  );
}

// A tela precisa distinguir erro de validação (marca campo) de erro de regra
// (mostra mensagem), então `fieldErrors` atravessa até o client.
export function participanteErrorResponse(error: unknown, fallbackMessage: string) {
  if (error instanceof ParticipanteRemoteError) {
    // 401/403/500 da API externa são falha de configuração nossa — viram 502
    // para a tela não sugerir que o usuário resolve. 404/409/422/429 já vêm com
    // mensagem apresentável e mantêm o próprio status.
    const status = error.status === 401 || error.status === 403 || error.status >= 500 ? 502 : error.status;
    return NextResponse.json({ error: error.message, fieldErrors: error.fieldErrors }, { status });
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 502 });
}

export async function readJsonBody<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

// Grava a alteração na trilha de auditoria SEM poder derrubar a resposta.
//
// Quando isto roda, a API externa já criou/editou/desativou o participante. Se o
// insert falhasse e o erro subisse, o operador leria "falha ao salvar" para algo
// que salvou, e tentaria de novo — duplicando cadastro. Perder uma linha de
// auditoria é ruim; fazer o operador duplicar dado é pior. A falha vai para o log
// do servidor, que é onde alguém consegue agir sobre ela.
export async function registrarAuditParticipante(entry: {
  email: string;
  cardId: string;
  participanteId: string;
  outcome: ParticipanteAuditOutcome;
}) {
  try {
    await insertParticipanteAudit(entry);
  } catch (error) {
    console.error(
      `[participantes] falha ao gravar auditoria outcome=${entry.outcome} card=${entry.cardId} participante=${entry.participanteId}`,
      error,
    );
  }
}
