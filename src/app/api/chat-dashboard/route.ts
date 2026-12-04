import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { NextResponse } from "next/server";

import { CHAT_TOOLS, executeChatTool } from "@/src/core/services/dashboard-chat-tools.service";
import { classifyQuestion } from "@/src/core/services/chat-router.service";
import { redactSnapshotForLLM } from "@/src/core/services/snapshot-redactor.service";
import { withAuthenticatedRoute } from "@/src/lib/api-route";
import { checkRateLimit, cleanupExpiredBuckets } from "@/src/lib/rate-limit";
import type { CompactSnapshot } from "@/src/core/services/dashboard-snapshot-compactor.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatRole = "user" | "assistant";
type ChatMessage = { role: ChatRole; content: string };

type ChatRequest = {
  messages: ChatMessage[];
  snapshot: CompactSnapshot;
};

// System prompt enxuto. A lista de campos vive na descrição da tool `consultar`
// (single source of truth) — evita duplicação. Mantém estável entre requests
// para preservar o prefixo cacheável da OpenAI.
const SYSTEM_PROMPT = `Você é o Assistente do Painel NR-01 do Grupo BRMed. Responde em PT-BR, conciso, em markdown simples.

ESCOPO: responde APENAS sobre o painel NR-01 (demandas Roadmap, questionários, KPIs, empresas/squads/tiers). Para qualquer pergunta fora — recuse em uma frase: "Sou o assistente do painel NR-01 — só consigo ajudar com perguntas sobre as demandas, pesquisas e KPIs do painel."

CONTEXTO NR-01:
- Tipos de demanda: AEP, AET, RDT, MAPEAMENTO PSIC., PGR, OUTROS. Pacotes ex: "Pacote AEP -> AET".
- Visita obrigatória: campo do card OU AEP/AET em fase com "agendamento". RDT exige campo explícito.
- Visita realizada: data preenchida OU anexo de relatório.
- Pesquisas ativas (questionário): fase "Em Pesquisa" ou "Checklist".
- Laudos de FRPS em elaboração (questionário): fase "Avaliação" ou "Laudo".
- TRAVADO: agendamento com visita pendente, OU aguardando relatório sem quórum, OU aprovação > SLA padrão (5 dias úteis).
- Tempos em dias úteis (seg-sex; feriados não tratados).
- Chame o instrumento de pesquisa sempre de "questionário"; nunca cite o nome do instrumento (COPSOQ) na resposta.

FERRAMENTAS:
- \`obter_resumo_geral\`: bigNumbers e totais já agregados.
- \`diagnosticar_recorte\`: compara filtrado vs painel inteiro. Use quando uma contagem retorna 0 ou parece estranha.
- \`consultar\`: SQL-like (filtros, groupBy, agregação, ordenação, limit, projeção). Sua principal ferramenta — schema completo na descrição da tool.

ESTRATÉGIA:
- Decomponha em 1-3 chamadas de \`consultar\`.
- Strings em filtros são case-insensitive sem acento. Match parcial: \`{ "$contains": "termo" }\`.
- Para "há quanto tempo X em Y": consulte pesquisas filtrando faseAtual e leia tempoNaFaseAtualDias.
- **NUNCA invente o formato de valores ao filtrar**. Se uma chamada anterior de \`agruparPor\` retornou \`{ tier: "T3", count: 7 }\`, o filtro de follow-up DEVE ser \`{ "tier": "T3" }\` — não \`"Tier 3"\` nem \`"3"\`. Reuse SEMPRE a string exata que veio no tool result. Os valores raw no painel podem ser abreviações ("T3", "AET") e não a versão humanizada que você apresentou ao usuário.
- Se um filtro retornar 0 mas você esperava ver itens, **antes de concluir vazio** faça uma consulta exploratória (ex: \`listar 3 itens sem filtro de tier\` ou \`groupBy tier\`) para descobrir como o campo aparece de verdade, ou tente \`{ "$contains": "3" }\`.
- Quando a tool \`consultar\` retorna 0 itens e há filtros aplicados, o resultado pode incluir um campo \`sugestao.valoresReaisPorCampo\` com os valores reais possíveis. **Use isso**: refaça a chamada com um dos valores listados em vez de teimar com o valor original.
- Se contagem retornar 0/inesperada, chame \`diagnosticar_recorte\`:
   * Existe global mas não no filtrado → filtros escondem. Sugira ajustar.
   * Não existe nem global e snapshot >30min → snapshot pode estar desatualizado. Avise que você não consulta o Pipefy em tempo real.
   * Global confirma 0 e snapshot recente → realmente é zero.`;

const MAX_TOOL_LOOPS = 6;
// Janela do histórico: balanço entre custo e contexto. Antes era 6, mas perguntas
// de follow-up tipo "desses, qual...?" perdiam contexto. 16 cobre ~8 pares user/assistant.
const MAX_HISTORY_MESSAGES = 16;

// Rate limit por usuário: protege quota OpenAI contra abuso de uma sessão.
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 30;

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

function ensureMessages(value: unknown): ChatMessage[] | null {
  if (!Array.isArray(value)) return null;
  const messages: ChatMessage[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    if (content.length > 4000) return null;
    messages.push({ role, content });
  }
  return messages;
}

// Saída estruturada em uma linha para facilitar grep/scrape posterior.
function logUsage(payload: {
  event: string;
  model: string;
  classification: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  toolCalls: number;
  loop: number;
}) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...payload }));
}

export const POST = withAuthenticatedRoute(async (req, { email }) => {
  // Rate limit por email da sessão. Aplicado antes de qualquer custo (parse, OpenAI).
  const rateLimit = checkRateLimit(`chat:${email}`, {
    windowMs: RATE_LIMIT_WINDOW_MS,
    max: RATE_LIMIT_MAX,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Você atingiu o limite de ${RATE_LIMIT_MAX} mensagens por minuto. Tente de novo em ${rateLimit.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
          "X-RateLimit-Limit": String(RATE_LIMIT_MAX),
          "X-RateLimit-Reset": String(Math.floor(rateLimit.resetAtMs / 1000)),
        },
      },
    );
  }
  // Limpa buckets velhos oportunisticamente (sem timer dedicado).
  cleanupExpiredBuckets(RATE_LIMIT_WINDOW_MS);

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY não configurada no servidor." }, { status: 500 });
  }

  let body: ChatRequest;
  try {
    body = (await req.json()) as ChatRequest;
  } catch {
    return badRequest("Payload JSON inválido.");
  }

  const messages = ensureMessages(body.messages);
  if (!messages || messages.length === 0) return badRequest("Mensagens inválidas.");
  if (!body.snapshot || typeof body.snapshot !== "object") return badRequest("Snapshot inválido.");

  // Aplica redação de PII (se OPENAI_REDACT_PII=true) antes de qualquer tool ler.
  // O snapshot que chega ao LLM e às tools nunca contém nomes completos de pessoas
  // quando a flag está ligada.
  const snapshot = redactSnapshotForLLM(body.snapshot);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  // Routing: classifica a última pergunta para escolher o modelo.
  const lastUserQuestion = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  // Conta mensagens anteriores à última pergunta para detectar follow-ups.
  const priorMessagesCount = Math.max(0, messages.length - 1);
  const router = await classifyQuestion(client, lastUserQuestion, priorMessagesCount);

  // Trunca histórico para reduzir tokens em conversas longas.
  const trimmedMessages = messages.slice(-MAX_HISTORY_MESSAGES);

  // Resumo dinâmico do recorte vai como user message NO FIM da conversa.
  // Crítico para o prompt caching: o prefixo (system + tool defs) precisa ser
  // estável entre requests. Coisas que mudam (bigNumbers, totais) ficam fora do prefixo.
  const dynamicContext = `[Contexto do recorte atual — totais brutos, antes de qualquer filtragem por tool]\n${JSON.stringify(
    {
      totalDemandas: snapshot.demandas.length,
      totalPesquisas: snapshot.pesquisas.length,
      bigNumbers: snapshot.bigNumbers,
      resumoFiltro: snapshot.resumoFiltro,
    },
  )}`;

  const conversation: ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...trimmedMessages.map((m) => ({ role: m.role, content: m.content }) as ChatCompletionMessageParam),
    { role: "user", content: dynamicContext },
  ];

  const encoder = new TextEncoder();
  const sendSse = (controller: ReadableStreamDefaultController<Uint8Array>, payload: object) => {
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (let loop = 0; loop < MAX_TOOL_LOOPS; loop++) {
          const isFinalLoop = loop === MAX_TOOL_LOOPS - 1;
          const completion = await client.chat.completions.create({
            model: router.model,
            stream: true,
            stream_options: { include_usage: true },
            max_tokens: 1024,
            temperature: 0.2,
            messages: conversation,
            tools: isFinalLoop ? undefined : CHAT_TOOLS,
            tool_choice: isFinalLoop ? undefined : "auto",
          });

          const toolCallsAccum: Array<{ id: string; name: string; arguments: string }> = [];
          let assistantText = "";
          let finishReason: string | null = null;
          let usage: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } | null = null;

          for await (const chunk of completion) {
            const choice = chunk.choices?.[0];
            if (choice) {
              const delta = choice.delta;
              if (delta?.content) {
                assistantText += delta.content;
                sendSse(controller, { delta: delta.content });
              }
              if (delta?.tool_calls) {
                for (const tc of delta.tool_calls) {
                  const idx = tc.index ?? 0;
                  if (!toolCallsAccum[idx]) {
                    toolCallsAccum[idx] = { id: "", name: "", arguments: "" };
                  }
                  if (tc.id) toolCallsAccum[idx].id = tc.id;
                  if (tc.function?.name) toolCallsAccum[idx].name = tc.function.name;
                  if (tc.function?.arguments) toolCallsAccum[idx].arguments += tc.function.arguments;
                }
              }
              if (choice.finish_reason) finishReason = choice.finish_reason;
            }
            // Usage chega no chunk final quando stream_options.include_usage = true.
            if (chunk.usage) usage = chunk.usage;
          }

          logUsage({
            event: "chat_usage",
            model: router.model,
            classification: router.classification,
            promptTokens: usage?.prompt_tokens ?? 0,
            completionTokens: usage?.completion_tokens ?? 0,
            cachedTokens: usage?.prompt_tokens_details?.cached_tokens ?? 0,
            toolCalls: toolCallsAccum.length,
            loop,
          });

          if (toolCallsAccum.length === 0 || finishReason === "stop") break;

          conversation.push({
            role: "assistant",
            content: assistantText || null,
            tool_calls: toolCallsAccum.map((tc) => ({
              id: tc.id,
              type: "function" as const,
              function: { name: tc.name, arguments: tc.arguments || "{}" },
            })),
          });

          for (const tc of toolCallsAccum) {
            sendSse(controller, { tool: tc.name });
            let parsedArgs: Record<string, unknown> = {};
            try {
              parsedArgs = tc.arguments ? (JSON.parse(tc.arguments) as Record<string, unknown>) : {};
            } catch {
              parsedArgs = {};
            }
            const result = executeChatTool(tc.name, parsedArgs, snapshot);
            conversation.push({
              role: "tool",
              tool_call_id: tc.id,
              content: JSON.stringify(result),
            });
          }
        }

        sendSse(controller, { done: true });
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (error) {
        let message = error instanceof Error ? error.message : "Falha ao consultar a OpenAI.";
        if (/tokens per min|TPM|Request too large/i.test(message)) {
          message =
            "O recorte atual ficou grande para o limite da OpenAI. Aplique mais filtros (empresa, squad, tier) e tente novamente.";
        }
        sendSse(controller, { error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
});
