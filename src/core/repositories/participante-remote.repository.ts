import "server-only";

import { copsoqApiBaseUrl, copsoqApiKey } from "@/src/core/constants/copsoq-api.constants";
import { parseParticipanteApiError, type ParticipanteApiError } from "@/src/core/services/participante-form.service";
import type {
  Participante,
  ParticipanteCanal,
  ParticipanteDesativacao,
  ParticipanteEnvioResultado,
  ParticipanteInput,
  ParticipanteListItem,
} from "@/src/types/participante";

// Cliente do CRUD de participantes da API COPSOQ (contrato STC-242).
//
//   GET   /api/v2/participante/{avaliacao_id}                    participants:read
//   GET   /api/v2/participante/{avaliacao_id}/{participante_id}  participants:read
//   POST  /api/v2/participante/{avaliacao_id}                    participants:create
//   PATCH /api/v2/participante/{participante_id}                 participants:update
//   POST  /api/v2/participante/{participante_id}/desativar       participants:delete
//   POST  /api/v2/participante/{participante_id}/enviar          participants:send  ← provisório
//
// O envio por participante ainda não tem contrato publicado: rota, escopo e corpo
// abaixo são a forma esperada (irmã de `/desativar`, canais no corpo). Quando o
// contrato sair, só `enviarConvite` muda — a rota BFF, a tela e o modal não sabem
// o caminho nem o formato.
//
// `avaliacao_id` é o card da PESQUISA COPSOQ — o mesmo id usado no quórum e no
// reenvio. Os escopos são isolados: a chave configurada aqui precisa dos
// quatro, senão cada rota devolve 403 por conta própria.
//
// Reaproveita host/chave do reenvio como fallback (mesma API), então nenhum
// secret novo é obrigatório para o painel subir.

export class ParticipanteRemoteError extends Error {
  status: number;
  fieldErrors: ParticipanteApiError["fieldErrors"];

  constructor({ status, message, fieldErrors }: ParticipanteApiError) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type RequestOptions = {
  method: "GET" | "POST" | "PATCH";
  path: string;
  body?: unknown;
};

async function callParticipanteApi({ method, path, body }: RequestOptions): Promise<unknown> {
  const base = copsoqApiBaseUrl();
  const key = copsoqApiKey();
  if (!base || !key) {
    throw new ParticipanteRemoteError({
      status: 500,
      message:
        "API de participantes não configurada no servidor (BASE_URL_API_NR_01/API_KEY_NR_01).",
      fieldErrors: [],
    });
  }

  const response = await fetch(`${base}/api/v2${path}`, {
    method,
    headers: {
      "X-API-Key": key,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const text = await response.text();
  let payload: unknown = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    // 401 (chave ausente/revogada) e 403 (chave sem o escopo da rota) são
    // configuração nossa, não erro do usuário — mensagem própria, sem repassar
    // o detalhe cru da API.
    if (response.status === 401) {
      throw new ParticipanteRemoteError({
        status: 401,
        message: "Falha de autenticação com a API de participantes. Verifique API_KEY_NR_01 no servidor.",
        fieldErrors: [],
      });
    }
    if (response.status === 403) {
      throw new ParticipanteRemoteError({
        status: 403,
        message:
          "A chave da API de participantes não tem escopo para esta operação. Peça ao time COPSOQ uma chave com participants:read/create/update/delete.",
        fieldErrors: [],
      });
    }
    throw new ParticipanteRemoteError(parseParticipanteApiError(response.status, payload));
  }

  return payload;
}

export async function listParticipantes(avaliacaoId: string): Promise<ParticipanteListItem[]> {
  const payload = await callParticipanteApi({ method: "GET", path: `/participante/${avaliacaoId}` });
  // Array vazio = avaliação existe e ninguém foi importado. Não é erro.
  return Array.isArray(payload) ? (payload as ParticipanteListItem[]) : [];
}

export async function getParticipante(avaliacaoId: string, participanteId: string): Promise<Participante> {
  const payload = await callParticipanteApi({
    method: "GET",
    path: `/participante/${avaliacaoId}/${participanteId}`,
  });
  return payload as Participante;
}

export async function createParticipante(avaliacaoId: string, body: ParticipanteInput): Promise<Participante> {
  const payload = await callParticipanteApi({ method: "POST", path: `/participante/${avaliacaoId}`, body });
  return payload as Participante;
}

export async function updateParticipante(participanteId: string, body: ParticipanteInput): Promise<Participante> {
  const payload = await callParticipanteApi({ method: "PATCH", path: `/participante/${participanteId}`, body });
  return payload as Participante;
}

export async function enviarConvite(
  participanteId: string,
  channels: ParticipanteCanal[],
): Promise<ParticipanteEnvioResultado> {
  const payload = await callParticipanteApi({
    method: "POST",
    path: `/participante/${participanteId}/enviar`,
    body: { channels },
  });
  return (payload ?? {}) as ParticipanteEnvioResultado;
}

export async function desativarParticipante(participanteId: string): Promise<ParticipanteDesativacao> {
  const payload = await callParticipanteApi({
    method: "POST",
    path: `/participante/${participanteId}/desativar`,
  });
  return payload as ParticipanteDesativacao;
}
