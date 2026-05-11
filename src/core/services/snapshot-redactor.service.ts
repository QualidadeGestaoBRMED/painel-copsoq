import "server-only";

import type { CompactSnapshot } from "@/src/core/services/dashboard-snapshot-compactor.service";

// Quando OPENAI_REDACT_PII=true, mascaramos nomes de pessoas no snapshot que vai
// para a OpenAI (gestorConta, responsavelElaboracao) — iniciais "Juliana Batista" → "J. B.".
// Empresas, squads e tiers permanecem (metadados empresariais, não PII de pessoa física).
// Aplicar do lado do servidor é crítico: as tools veem o snapshot já redacted, então o
// LLM nunca tem acesso aos nomes completos.

function isRedactionEnabled() {
  return process.env.OPENAI_REDACT_PII === "true" || process.env.OPENAI_REDACT_PII === "1";
}

function redactPersonName(name: string | null | undefined): string | null {
  if (!name) return name ?? null;
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  // Pega a inicial de cada palavra alfabética com >1 caractere (filtra "de", "da", "do" também).
  const initials = trimmed
    .split(/\s+/)
    .filter((part) => part.length > 1 && /^[\p{L}]/u.test(part))
    .map((part) => part[0]!.toUpperCase())
    .join(". ");
  return initials ? `${initials}.` : trimmed[0]!.toUpperCase() + ".";
}

export function redactSnapshotForLLM(snapshot: CompactSnapshot): CompactSnapshot {
  if (!isRedactionEnabled()) return snapshot;
  return {
    ...snapshot,
    demandas: snapshot.demandas.map((d) => ({
      ...d,
      gestorConta: (redactPersonName(d.gestorConta) ?? "") as string,
      responsavelElaboracao: redactPersonName(d.responsavelElaboracao),
    })),
    pesquisas: snapshot.pesquisas.map((p) => ({
      ...p,
      gestorConta: redactPersonName(p.gestorConta),
      responsavelElaboracao: redactPersonName(p.responsavelElaboracao),
    })),
  };
}
