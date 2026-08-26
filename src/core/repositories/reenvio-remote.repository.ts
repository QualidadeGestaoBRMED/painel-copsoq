import "server-only";

import { copsoqApiBaseUrl, copsoqApiKey } from "@/src/core/constants/copsoq-api.constants";
import type { ParticipanteCanal } from "@/src/types/participante";

// Cliente da API externa que dispara o reenvio de pesquisas COPSOQ/HSE-IT.
// Documentação: https://copsoq-quest-api.onrender.com/docs
//
// Contrato: GET/POST /api/v2/participantes/{avaliacao_id}/reenvio.
// O `avaliacao_id` nessa rota é o card da PESQUISA COPSOQ (confirmado com o
// time que mantém a API) — não o card de execução AEP/AET do Roadmap.

export type ReenvioDestinatario = { email: string; nome: string };

export type ReenvioStatus = "em_andamento" | "em_avaliacao" | "finalizado" | "arquivado" | "invalido" | null;

export type ReenvioElegibilidade =
  | {
      elegivel: false;
      nome_empresa: string;
      status: ReenvioStatus;
      descricao: string | null;
    }
  | {
      elegivel: true;
      nome_empresa: string;
      pesquisa_id: number;
      total_destinatarios: number;
      destinatarios: ReenvioDestinatario[];
      ultimo_envio_em: string | null;
    };

export type ReenvioDisparoResultado = {
  enviados_para: number;
  enviado_em: string;
};

// A consulta individual responde mais enxuta que a do lote: sem `destinatarios`
// (quem chamou já sabe de quem se trata) e sem `nome_empresa`. Tipo próprio em
// vez de reaproveitar `ReenvioElegibilidade` — herdar aquele prometeria à tela
// campos que não vêm, e a tela confiaria neles.
//
// Na recusa, a `descricao` é da PESSOA ("Este participante já respondeu à
// pesquisa.", "Este participante está desativado."), não da avaliação. É texto de
// operador e vai para a tela como veio.
export type ReenvioElegibilidadeParticipante =
  | { elegivel: true; pesquisa_id: number; total_destinatarios: number }
  | { elegivel: false; status: ReenvioStatus; descricao: string | null };

export class ReenvioRemoteError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Mesma rede de proteção do CRUD: a API responde 400 (não 403) a cabeçalho sem
// forma de e-mail, e não vale derrubar um reenvio por causa da auditoria. Sessão
// estranha faz o cabeçalho sair de fora e a API gravar a chave.
function operatorEmailHeader(email: string | null | undefined): Record<string, string> {
  const valor = String(email ?? "").trim();
  const valido = valor.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
  return valido ? { "X-Operator-Email": valor } : {};
}

// `participanteId` recorta a mesma rota para uma pessoa (`?participant_id=`).
// Sem ele é o lote de hoje — a API trata a ausência do param como "todos os
// elegíveis", então não há caminho novo a manter do nosso lado.
async function callReenvioApi(
  cardId: string,
  method: "GET" | "POST",
  {
    operatorEmail,
    participanteId,
    canal,
  }: { operatorEmail?: string | null; participanteId?: string | null; canal?: ParticipanteCanal | null } = {},
) {
  const base = copsoqApiBaseUrl();
  const key = copsoqApiKey();
  if (!base || !key) {
    throw new ReenvioRemoteError(
      "API de reenvio não configurada no servidor (BASE_URL_API_NR_01/API_KEY_NR_01).",
      500,
    );
  }

  // `channel` só existe acompanhado de `participant_id` — restringir o lote a um
  // canal é outra decisão de produto, e a API recusa a combinação com 422. Montar
  // aqui, e não no chamador, é o que garante que a regra não escape.
  const params = new URLSearchParams();
  if (participanteId) params.set("participant_id", participanteId);
  if (participanteId && canal) params.set("channel", canal);
  const query = params.size ? `?${params}` : "";
  const response = await fetch(`${base}/api/v2/participantes/${cardId}/reenvio${query}`, {
    method,
    headers: { "X-API-Key": key, ...operatorEmailHeader(operatorEmail) },
    cache: "no-store",
  });

  const text = await response.text();
  let payload: Record<string, unknown> = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      // Nunca repassar detalhe de autenticação ao usuário final — isso é
      // problema de configuração do servidor, não algo que ele resolve.
      throw new ReenvioRemoteError(
        "Falha de autenticação com a API de reenvio. Verifique API_KEY_NR_01 no servidor.",
        502,
      );
    }
    const fallback =
      response.status === 429
        ? "Muitas requisições na API de reenvio — aguarde um instante."
        : `Erro ${response.status} na API de reenvio.`;
    const detail = typeof payload.detail === "string" && payload.detail ? payload.detail : fallback;
    console.error(
      `[reenvio] ${method} /api/v2/participantes/${cardId}/reenvio${query} respondeu ${response.status}: ${detail}`,
    );
    throw new ReenvioRemoteError(detail, response.status);
  }

  return payload;
}

// A API em produção já divergiu da própria documentação (OpenAPI descreve
// snake_case; o disparo real respondeu em camelCase — "enviadosPara" em vez
// de "enviados_para"). Em vez de confiar numa grafia só e quebrar de novo na
// próxima divergência, cada campo aceita as duas formas.
function pick(payload: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (payload[key] !== undefined) return payload[key];
  }
  return undefined;
}

export async function fetchReenvioElegibilidade(cardId: string): Promise<ReenvioElegibilidade> {
  const payload = await callReenvioApi(cardId, "GET");
  const elegivel = Boolean(payload.elegivel);
  const nomeEmpresa = String(pick(payload, "nome_empresa", "nomeEmpresa") ?? "");

  if (!elegivel) {
    return {
      elegivel: false,
      nome_empresa: nomeEmpresa,
      status: (pick(payload, "status") as ReenvioStatus) ?? null,
      descricao: (pick(payload, "descricao") as string | null) ?? null,
    };
  }

  return {
    elegivel: true,
    nome_empresa: nomeEmpresa,
    pesquisa_id: Number(pick(payload, "pesquisa_id", "pesquisaId") ?? 0),
    total_destinatarios: Number(pick(payload, "total_destinatarios", "totalDestinatarios") ?? 0),
    destinatarios: (pick(payload, "destinatarios") as ReenvioDestinatario[]) ?? [],
    ultimo_envio_em: (pick(payload, "ultimo_envio_em", "ultimoEnvioEm") as string | null) ?? null,
  };
}

// Elegibilidade de uma pessoa: mesma rota do lote, recortada pelo
// `participant_id`. Consulta pura — não dispara nada.
//
// Os códigos são de referência, não de configuração: 404 = id não existe nesta
// avaliação, 409 = já respondeu ou está desativado (não retentável), 422 = id não
// é UUID (erro nosso). Sem cooldown: consultar não é disparar, e não consome nem
// adia o intervalo mínimo do lote.
export async function fetchReenvioElegibilidadeParticipante(
  cardId: string,
  participanteId: string,
  canal?: ParticipanteCanal | null,
): Promise<ReenvioElegibilidadeParticipante> {
  const payload = await callReenvioApi(cardId, "GET", { participanteId, canal });
  if (!payload.elegivel) {
    return {
      elegivel: false,
      status: (pick(payload, "status") as ReenvioStatus) ?? null,
      descricao: (pick(payload, "descricao") as string | null) ?? null,
    };
  }
  return {
    elegivel: true,
    pesquisa_id: Number(pick(payload, "pesquisa_id", "pesquisaId") ?? 0),
    total_destinatarios: Number(pick(payload, "total_destinatarios", "totalDestinatarios") ?? 0),
  };
}

// Disparo para uma pessoa, opcionalmente restrito a um canal.
//
// `canal` **só restringe, nunca amplia**: tem de estar entre os habilitados do
// cadastro, e a API devolve 422 se não estiver. Habilitar canal por query param
// contornaria a estratégia de canal e poderia mandar mensagem para um contato que
// a pessoa não autorizou — por isso o painel intersecta com `channels` antes de
// oferecer a caixa, em vez de descobrir no 422.
//
// Omitir `canal` mantém o comportamento do lote: todos os canais habilitados. É o
// que o painel manda quando o operador deixa tudo marcado — não há restrição a
// pedir, e pedir uma restrição vazia só criaria caminho para um 422 inútil.
//
// O canal não escolhido NÃO vira `NOT_SENT`: ele não foi recusado, não foi pedido.
// Isso importa para a tela — a causa ao lado dos canais não vai passar a acusar
// falha num canal que o operador deliberadamente deixou de fora.
export async function dispararReenvioParticipante(
  cardId: string,
  participanteId: string,
  { canal, operatorEmail }: { canal?: ParticipanteCanal | null; operatorEmail?: string | null } = {},
): Promise<ReenvioDisparoResultado> {
  const payload = await callReenvioApi(cardId, "POST", { participanteId, canal, operatorEmail });
  return {
    enviados_para: Number(pick(payload, "enviados_para", "enviadosPara") ?? 0),
    enviado_em: String(pick(payload, "enviado_em", "enviadoEm") ?? ""),
  };
}

// O e-mail do operador vai junto: o reenvio em lote é ato de pessoa, e sem ele a
// trilha da API grava a chave do painel — que é a mesma para todo mundo.
export async function dispararReenvio(
  cardId: string,
  operatorEmail?: string | null,
): Promise<ReenvioDisparoResultado> {
  const payload = await callReenvioApi(cardId, "POST", { operatorEmail });
  return {
    enviados_para: Number(pick(payload, "enviados_para", "enviadosPara") ?? 0),
    enviado_em: String(pick(payload, "enviado_em", "enviadoEm") ?? ""),
  };
}
