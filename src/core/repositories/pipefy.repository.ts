import {
  QUERY_CARD_HISTORY,
  QUERY_DETAILS,
  QUERY_DISCOVERY,
  QUERY_HEALTH,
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
      const response = await fetch("/api/pipefy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });

      const payload = await response.json();
      const retryable = response.status >= 500 || response.status === 429;
      if (retryable && attempt < retries) {
        await sleep(400 * 2 ** attempt);
        attempt += 1;
        continue;
      }

      if (!response.ok || payload?.errors?.length) {
        throw new Error(
          payload?.errors?.[0]?.message ||
            `Falha na API Pipefy (${response.status}). Tente novamente em instantes.`,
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

