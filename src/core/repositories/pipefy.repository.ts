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
      const { status, payload } = await callPipefy(query, variables);

      const retryable = status >= 500 || status === 429;
      if (retryable && attempt < retries) {
        await sleep(400 * 2 ** attempt);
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

// No servidor (cron, server actions) chamamos a fonte diretamente — sem URL relativa.
// No browser, mantemos a chamada via /api/pipefy para preservar a barreira de auth.
async function callPipefy(query: string, variables?: Record<string, unknown>) {
  if (typeof window === "undefined") {
    const { runPipefyQuery } = await import("@/src/data/pipefy.data");
    const result = await runPipefyQuery(query, variables);
    return { status: result.status, payload: result.payload as Record<string, unknown> };
  }
  const response = await fetch("/api/pipefy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json();
  return { status: response.status, payload };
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
