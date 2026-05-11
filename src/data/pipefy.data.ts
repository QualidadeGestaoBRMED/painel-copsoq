import "server-only";

import { cache } from "react";

const PIPEFY_API_URL = "https://api.pipefy.com/graphql";

// Token só pode vir de PIPEFY_TOKEN (server-side). Variáveis NEXT_PUBLIC_* são
// embutidas no bundle do cliente pelo Next, então jamais devem carregar segredos.
export const getPipefyToken = cache(() => {
  return process.env.PIPEFY_TOKEN || "";
});

export async function runPipefyQuery(query: string, variables?: Record<string, unknown>) {
  const token = getPipefyToken();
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
  let payload: unknown = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { errors: [{ message: "Resposta inválida da API Pipefy." }] };
  }

  return { status: upstream.status, payload };
}

