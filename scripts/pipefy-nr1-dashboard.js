#!/usr/bin/env node
"use strict";

/**
 * Pipefy NR-01 timeline extractor
 *
 * Usage:
 *   PIPEFY_TOKEN=your_token node scripts/pipefy-nr1-dashboard.js
 *
 * Optional env vars:
 *   PIPEFY_API_URL=https://api.pipefy.com/graphql
 *   PIPEFY_PAGE_SIZE=50
 *   PIPEFY_MAX_RETRIES=5
 *   PIPEFY_BASE_DELAY_MS=500
 */

const PIPEFY_API_URL = process.env.PIPEFY_API_URL || "https://api.pipefy.com/graphql";
const PIPEFY_TOKEN = process.env.PIPEFY_TOKEN;

const PHASE_IDS = ["315003799", "315059815", "315003819", "315351874"];
const COPSOQ_PIPE_ID = "306675128";
const ROADMAP_DOC_TYPE_VALUE = "ROADMAP NR 01";
const DOC_TYPE_FIELD_ID = "tipo_de_documento";

const PAGE_SIZE = Number(process.env.PIPEFY_PAGE_SIZE || 50);
const MAX_RETRIES = Number(process.env.PIPEFY_MAX_RETRIES || 5);
const BASE_DELAY_MS = Number(process.env.PIPEFY_BASE_DELAY_MS || 500);
const PHASE_SLA_DAYS = Number(process.env.PIPEFY_PHASE_SLA_DAYS || 5);

const PARENT_FIELDS = {
  dataSolicitacao: "informar_data_e_hora_de_solicita_o_do_cliente_e_mail",
  tierCliente: "informar_o_tier_que_pertence_o_cliente",
  squad: "informar_o_seu_squad",
  visitaTecnica: "informar_data_da_realiza_o_da_visita",
  relatorioAEP: "anexar_relat_rio_elaborado",
  pgrElaborado: "documento_aprovado",
};

const CHILD_FIELDS = {
  quorumPesquisa: "quorum_atingido",
};

const QUERY_DISCOVERY = `
query getCardsByPhase($phaseId: ID!, $after: String, $first: Int!) {
  phase(id: $phaseId) {
    cards(first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      edges {
        node {
          id
          title
          fields {
            field { id }
            report_value
          }
        }
      }
    }
  }
}
`;

const QUERY_DETAILS = `
query getCardDetails($cardId: ID!) {
  card(id: $cardId) {
    phases_history {
      phase { name }
      firstTimeIn
      duration
    }
    child_relations {
      cards {
        id
        pipe { id }
        current_phase { name }
        fields {
          field { id label }
          report_value
        }
      }
    }
  }
}
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseFieldsToMap(fields = []) {
  const out = {};
  for (const item of fields) {
    const fieldId = item?.field?.id;
    if (!fieldId) continue;
    out[fieldId] = item?.report_value ?? null;
  }
  return out;
}

function isFilled(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function quorumToBoolean(value) {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  if (
    normalized === "sim" ||
    normalized === "true" ||
    normalized.includes("atingido") ||
    normalized === "ok"
  ) {
    return true;
  }
  if (
    normalized === "nao" ||
    normalized === "false" ||
    normalized.includes("pendente") ||
    normalized.includes("nao atingido")
  ) {
    return false;
  }
  return null;
}

function daysSince(dateValue) {
  if (!dateValue) return null;
  const dt = new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return null;
  const diffMs = Date.now() - dt.getTime();
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

function calcAgingFromPhasesHistory(phasesHistory = []) {
  if (!Array.isArray(phasesHistory) || phasesHistory.length === 0) {
    return { faseAtual: null, agingDias: null };
  }

  const valid = phasesHistory
    .filter((p) => p?.firstTimeIn)
    .map((p) => ({
      fase: p?.phase?.name ?? null,
      firstTimeIn: p.firstTimeIn,
      ts: new Date(p.firstTimeIn).getTime(),
    }))
    .filter((p) => !Number.isNaN(p.ts))
    .sort((a, b) => b.ts - a.ts);

  if (valid.length === 0) {
    return { faseAtual: null, agingDias: null };
  }

  const current = valid[0];
  return {
    faseAtual: current.fase,
    agingDias: daysSince(current.firstTimeIn),
  };
}

async function pipefyRequest({ query, variables, attempt = 1 }) {
  try {
    const response = await fetch(PIPEFY_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${PIPEFY_TOKEN}`,
      },
      body: JSON.stringify({ query, variables }),
    });

    const isRetryableStatus = response.status >= 500 || response.status === 429;

    let payload = null;
    try {
      payload = await response.json();
    } catch (_) {
      payload = null;
    }

    const hasRetryableGraphQLError =
      Array.isArray(payload?.errors) &&
      payload.errors.some((err) => {
        const msg = String(err?.message || "").toLowerCase();
        return msg.includes("timeout") || msg.includes("internal") || msg.includes("temporar");
      });

    if ((isRetryableStatus || hasRetryableGraphQLError) && attempt < MAX_RETRIES) {
      const delay = BASE_DELAY_MS * 2 ** (attempt - 1);
      await sleep(delay);
      return pipefyRequest({ query, variables, attempt: attempt + 1 });
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${JSON.stringify(payload?.errors || payload || {})}`);
    }

    if (payload?.errors?.length) {
      throw new Error(`GraphQL errors: ${JSON.stringify(payload.errors)}`);
    }

    return payload?.data;
  } catch (error) {
    if (attempt < MAX_RETRIES) {
      const delay = BASE_DELAY_MS * 2 ** (attempt - 1);
      await sleep(delay);
      return pipefyRequest({ query, variables, attempt: attempt + 1 });
    }
    throw error;
  }
}

async function fetchAllCardsByPhase(phaseId) {
  const cards = [];
  let after = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const data = await pipefyRequest({
      query: QUERY_DISCOVERY,
      variables: { phaseId, after, first: PAGE_SIZE },
    });

    const conn = data?.phase?.cards;
    const edges = conn?.edges || [];
    for (const edge of edges) {
      if (edge?.node) {
        cards.push(edge.node);
      }
    }

    hasNextPage = Boolean(conn?.pageInfo?.hasNextPage);
    after = conn?.pageInfo?.endCursor || null;
  }

  return cards;
}

function filterRoadmapNR01(cards) {
  return cards.filter((card) => {
    const fieldsMap = parseFieldsToMap(card?.fields);
    const docType = fieldsMap[DOC_TYPE_FIELD_ID];
    return String(docType || "").trim().toUpperCase() === ROADMAP_DOC_TYPE_VALUE;
  });
}

async function fetchCardDetails(cardId) {
  const data = await pipefyRequest({
    query: QUERY_DETAILS,
    variables: { cardId },
  });
  return data?.card || null;
}

function inferCurrentStepIndex({ faseAtual, relatorioAEPDone, pgrDone }) {
  if (pgrDone) return 4;
  if (relatorioAEPDone) return 3;

  const fase = normalizeText(faseAtual);
  if (fase.includes("aprov")) return 4;
  if (fase.includes("relatorio")) return 2;
  if (fase.includes("pesquisa") || fase.includes("copsoq")) return 2;
  if (fase.includes("agenda") || fase.includes("visita")) return 1;
  if (fase.includes("triagem") || fase.includes("analise")) return 0;
  return null;
}

function buildStepperSemaforo({
  currentStepIndex,
  agingDias,
  kickoffDone,
  visitaDone,
  pesquisaDone,
  laudoDone,
  pgrDone,
}) {
  const steps = [
    { key: "kickoff", label: "Kick-off", done: kickoffDone },
    { key: "visita", label: "Visita", done: visitaDone },
    { key: "pesquisa", label: "Pesquisa", done: pesquisaDone },
    { key: "laudo", label: "Laudo", done: laudoDone },
    { key: "pgr", label: "PGR", done: pgrDone },
  ];

  return steps.map((step, idx) => {
    if (step.done) return { ...step, semaforo: "verde", status: "concluido" };
    if (currentStepIndex === idx) {
      if ((agingDias ?? 0) > PHASE_SLA_DAYS) {
        return { ...step, semaforo: "vermelho", status: "gargalo" };
      }
      return { ...step, semaforo: "amarelo", status: "em_andamento" };
    }
    return { ...step, semaforo: "cinza", status: "pendente" };
  });
}

function classifySaude({ faseAtual, agingDias, visitaDone, quorumPesquisa, relatorioAEPDone }) {
  const fase = normalizeText(faseAtual);

  if (fase.includes("agendamento") && !visitaDone) {
    return { statusSaude: "Aguardando Agendamento", situacao: "TRAVADO" };
  }

  if (fase.includes("aguardando relatorio") && quorumPesquisa === false && relatorioAEPDone) {
    return { statusSaude: "Gargalo de Pesquisa", situacao: "TRAVADO" };
  }

  if (fase.includes("aprovacao") && (agingDias ?? 0) > PHASE_SLA_DAYS) {
    return { statusSaude: "Aguardando Aprovação Cliente", situacao: "TRAVADO" };
  }

  return { statusSaude: "No Prazo", situacao: "SAUDAVEL" };
}

function mapCardToControleGeral(card, details) {
  const parentFields = parseFieldsToMap(card?.fields);
  const { faseAtual, agingDias } = calcAgingFromPhasesHistory(details?.phases_history || []);

  const childCards = details?.child_relations?.cards || [];
  const copsoqCard = childCards.find((c) => String(c?.pipe?.id || "") === COPSOQ_PIPE_ID);
  const copsoqFields = parseFieldsToMap(copsoqCard?.fields || []);
  const quorumPesquisaRaw = copsoqFields[CHILD_FIELDS.quorumPesquisa] || null;
  const quorumPesquisa = quorumToBoolean(quorumPesquisaRaw);

  const kickoffDone = isFilled(parentFields[PARENT_FIELDS.dataSolicitacao]);
  const visitaDone = isFilled(parentFields[PARENT_FIELDS.visitaTecnica]);
  const relatorioAEPDone = isFilled(parentFields[PARENT_FIELDS.relatorioAEP]);
  const pgrDone = isFilled(parentFields[PARENT_FIELDS.pgrElaborado]);
  const pesquisaDone = quorumPesquisa === true;

  const currentStepIndex = inferCurrentStepIndex({
    faseAtual,
    relatorioAEPDone,
    pgrDone,
  });

  const semaforoEtapas = buildStepperSemaforo({
    currentStepIndex,
    agingDias,
    kickoffDone,
    visitaDone,
    pesquisaDone,
    laudoDone: relatorioAEPDone,
    pgrDone,
  });

  const saude = classifySaude({
    faseAtual,
    agingDias,
    visitaDone,
    quorumPesquisa,
    relatorioAEPDone,
  });

  return {
    cardPaiId: card.id,
    titulo: card.title,
    "Status de Saúde": saude.statusSaude,
    Situação: saude.situacao,
    "Kick-off": {
      "Data Solicitação": parentFields[PARENT_FIELDS.dataSolicitacao] || null,
      "Tier / Squad": {
        tier: parentFields[PARENT_FIELDS.tierCliente] || null,
        squad: parentFields[PARENT_FIELDS.squad] || null,
      },
    },
    "Visita Técnica": {
      data: parentFields[PARENT_FIELDS.visitaTecnica] || null,
    },
    "Pesquisa COPSOQ": {
      cardFilhoId: copsoqCard?.id || null,
      "Status Pesquisa": copsoqCard?.current_phase?.name || null,
      "Quórum Pesquisa": quorumPesquisaRaw,
      "Quórum Atingido": quorumPesquisa,
    },
    "Entrega PGR": {
      "Relatório AEP": parentFields[PARENT_FIELDS.relatorioAEP] || null,
      "PGR Elaborado": parentFields[PARENT_FIELDS.pgrElaborado] || null,
    },
    "Aging Fase Atual": {
      fase: faseAtual,
      dias: agingDias,
    },
    Stepper: {
      slaDias: PHASE_SLA_DAYS,
      faseAtualEtapaIndex: currentStepIndex,
      etapas: semaforoEtapas,
    },
  };
}

async function run() {
  if (!PIPEFY_TOKEN) {
    throw new Error("Defina PIPEFY_TOKEN no ambiente para autenticar na API do Pipefy.");
  }

  const allCards = [];
  for (const phaseId of PHASE_IDS) {
    const cards = await fetchAllCardsByPhase(phaseId);
    allCards.push(...cards);
  }

  const filteredNR1Cards = filterRoadmapNR01(allCards);

  const results = [];
  for (const card of filteredNR1Cards) {
    const details = await fetchCardDetails(card.id);
    results.push(mapCardToControleGeral(card, details));
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    source: {
      phaseIds: PHASE_IDS,
      childPipeId: COPSOQ_PIPE_ID,
      docTypeFilter: ROADMAP_DOC_TYPE_VALUE,
    },
    totals: {
      cardsScanned: allCards.length,
      cardsFilteredNR1: filteredNR1Cards.length,
      cardsDetailed: results.length,
    },
    rows: results,
  };

  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

run().catch((error) => {
  console.error("[ERRO] Falha na extração do dashboard NR-01.");
  console.error(error?.stack || error?.message || error);
  process.exit(1);
});
