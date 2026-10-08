import {
  COPSOQ_ACTIVE_PHASE_HINTS,
  COPSOQ_PIPE_ID,
  QUERY_CARD_HISTORY,
  QUERY_DETAILS,
  QUERY_DISCOVERY,
  QUERY_HEALTH,
  QUERY_PIPE_PHASES,
} from "@/src/core/constants/pipefy.constants";
import type { CardDetails, CardNode, PhaseHistory } from "@/src/types/dashboard";

const PIPEFY_API_URL = "https://api.pipefy.com/graphql";

const MAX_RETRIES_429 = 6;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function gqlRequest<T>({
  query,
  variables,
  retries = 4,
}: {
  query: string;
  variables?: Record<string, unknown>;
  retries?: number;
}): Promise<T> {
  let attempt = 0;
  let lastError: unknown = null;

  while (attempt <= retries) {
    try {
      const { status, payload, retryAfterMs } = await callPipefy(query, variables);

      // 429 é o limite de requisições (volta como HTML do Cloudflare): espera o que a API pede
      // e tenta mais vezes que nos erros 5xx, que costumam passar em segundos.
      const limitado = status === 429;
      const retryable = status >= 500 || limitado;
      if (retryable && attempt < (limitado ? Math.max(retries, MAX_RETRIES_429) : retries)) {
        await sleep(limitado ? Math.max(retryAfterMs ?? 0, Math.min(2000 * 2 ** attempt, 30_000)) : 400 * 2 ** attempt);
        attempt += 1;
        continue;
      }

      if (status < 200 || status >= 300 || payload?.errors?.length) {
        throw new Error(
          payload?.errors?.[0]?.message ||
            `Falha na API Pipefy (${status}). Tente novamente em instantes.`,
        );
      }

      return payload.data as T;
    } catch (error) {
      lastError = error;
      if (attempt >= retries) break;
      await sleep(400 * 2 ** attempt);
      attempt += 1;
    }
  }
  throw lastError;
}

// Cron/server chamam o Pipefy direto; browser passa pela API interna autenticada.
type PipefyResponse = {
  status: number;
  payload: { data?: unknown; errors?: Array<{ message?: string }> };
  retryAfterMs?: number | null;
};

async function callPipefy(query: string, variables?: Record<string, unknown>): Promise<PipefyResponse> {
  if (typeof window === "undefined") {
    const token = process.env.PIPEFY_TOKEN || "";
    if (!token) {
      return {
        status: 500,
        payload: { errors: [{ message: "Token Pipefy ausente no .env (defina PIPEFY_TOKEN)." }] },
      };
    }

    const upstream = await fetch(PIPEFY_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query, variables: variables ?? {} }),
      cache: "no-store",
    });

    const text = await upstream.text();
    let payload: { data?: unknown; errors?: Array<{ message?: string }> };
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { errors: [{ message: "Resposta inválida da API Pipefy." }] };
    }

    const retryAfter = Number(upstream.headers.get("retry-after"));
    return { status: upstream.status, payload, retryAfterMs: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null };
  }

  const response = await fetch("/api/pipefy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const payload = (await response.json()) as { data?: unknown; errors?: Array<{ message?: string }> };
  return { status: response.status, payload, retryAfterMs: null };
}

export async function healthCheck() {
  return gqlRequest<{ me: { id: string } }>({ query: QUERY_HEALTH, retries: 1 });
}

export async function fetchAllCardsByPhase(phaseId: string) {
  type PhaseCardsResponse = {
    phase: {
      cards: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        edges: Array<{ node: CardNode }>;
      };
    } | null;
  };

  const cards: CardNode[] = [];
  let hasNextPage = true;
  let after: string | null = null;

  while (hasNextPage) {
    const data: PhaseCardsResponse = await gqlRequest<PhaseCardsResponse>({
      query: QUERY_DISCOVERY,
      variables: { phaseId, after },
    });

    const conn: NonNullable<PhaseCardsResponse["phase"]>["cards"] | undefined = data.phase?.cards;
    const edges: Array<{ node: CardNode }> = conn?.edges ?? [];
    edges.forEach((e: { node: CardNode }) => {
      if (e?.node) cards.push(e.node);
    });
    hasNextPage = Boolean(conn?.pageInfo?.hasNextPage);
    after = conn?.pageInfo?.endCursor ?? null;
  }

  return cards;
}

export async function fetchCardDetails(cardId: string) {
  const data = await gqlRequest<{ card: CardDetails | null }>({
    query: QUERY_DETAILS,
    variables: { cardId },
  });
  return data.card;
}

export async function fetchCardHistory(cardId: string) {
  const data = await gqlRequest<{
    card: { title: string; phases_history: PhaseHistory[] } | null;
  }>({
    query: QUERY_CARD_HISTORY,
    variables: { id: cardId },
  });
  return data.card;
}

export async function fetchPipePhases(pipeId: string) {
  const data = await gqlRequest<{
    pipe: { id: string; phases: Array<{ id: string; name: string | null }> } | null;
  }>({
    query: QUERY_PIPE_PHASES,
    variables: { pipeId },
  });
  return data.pipe?.phases ?? [];
}

export async function fetchCopsoqActiveCards() {
  const normalizePhaseText = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const normalizedHints = COPSOQ_ACTIVE_PHASE_HINTS.map((hint) => normalizePhaseText(hint));
  const phases = await fetchPipePhases(COPSOQ_PIPE_ID);
  const activePhases = phases.filter((phase) => {
    const normalizedPhaseName = normalizePhaseText(String(phase.name ?? ""));
    return normalizedHints.some((hint) => normalizedPhaseName.includes(hint));
  });

  const batches = await Promise.all(activePhases.map((phase) => fetchAllCardsByPhase(phase.id)));
  const dedup = new Map<string, CardNode>();
  batches.flat().forEach((card) => {
    if (!dedup.has(card.id)) dedup.set(card.id, card);
  });
  return Array.from(dedup.values());
}

export async function fetchCopsoqCards() {
  const phases = await fetchPipePhases(COPSOQ_PIPE_ID);
  const batches = await Promise.all(phases.map((phase) => fetchAllCardsByPhase(phase.id)));
  const dedup = new Map<string, CardNode>();
  batches.flat().forEach((card) => {
    if (!dedup.has(card.id)) dedup.set(card.id, card);
  });
  return Array.from(dedup.values());
}
