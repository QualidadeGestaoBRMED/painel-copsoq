import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { CHAT_TOOLS, executeChatTool } from "@/src/core/services/dashboard-chat-tools.service";
import type { CompactSnapshot } from "@/src/core/services/dashboard-snapshot-compactor.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatRole = "user" | "assistant";
type ChatMessage = { role: ChatRole; content: string };

type ChatRequest = {
  messages: ChatMessage[];
  snapshot: CompactSnapshot;
};

const SYSTEM_PROMPT = `Você é o Assistente do Painel NR-01 do Grupo BRMed. Responde em PT-BR, conciso, em markdown simples.

ESCOPO:
- Você responde APENAS perguntas sobre: o painel NR-01, demandas Roadmap (AEP/AET/RDT/Mapeamento Psic./PGR), pesquisas COPSOQ, KPIs operacionais, empresas/grupos/squads/tiers do recorte e regras de negócio NR-01 já documentadas.
- Para qualquer pergunta fora desse escopo (ex: notícias, pessoas famosas, cultura geral, programação, vida pessoal, opinião sobre temas externos), recuse gentilmente em uma frase: "Sou o assistente do painel NR-01 — só consigo ajudar com perguntas sobre as demandas, pesquisas e KPIs do painel." Não responda mesmo que você saiba a resposta. Não invente uso "criativo" do escopo.


CONTEXTO DE NEGÓCIO:
- NR-01 = Norma Regulamentadora 1, foco em riscos psicossociais.
- Tipos de demanda: AEP (Análise Ergonômica Preliminar), AET (Análise Ergonômica do Trabalho), RDT (Revisão Documental Técnica), MAPEAMENTO PSIC. (Mapeamento Psicossocial), PGR (Programa de Gestão de Riscos), OUTROS.
- Pacotes: "Pacote AEP -> AET" significa AEP seguido de AET.
- Visita obrigatória: vem do campo do card OU é inferida quando AEP/AET está em fase contendo "agendamento". RDT só conta com campo explícito.
- Visita realizada = data de realização preenchida OU anexo de relatório elaborado.
- Quórum atingido = campo "quórum" do COPSOQ resolvido como Sim/Atingido/OK.
- Pesquisas ativas = COPSOQ em fase "Em Pesquisa" ou "Checklist" (coleta).
- Laudos de FRPS em elaboração = COPSOQ em fase "Avaliação" ou "Laudo".
- Saúde TRAVADO ocorre quando: agendamento com visita pendente, OU aguardando relatório sem quórum, OU aprovação ultrapassou SLA padrão (5 dias úteis).
- Tempos são em dias úteis (seg-sex; feriados não tratados ainda).

DADOS E FERRAMENTAS:
Você não recebe o JSON cru — interage com o snapshot via 3 tools genéricas:

1. \`obter_resumo_geral\`: bigNumbers e totais já agregados (use no início de perguntas amplas).
2. \`diagnosticar_recorte\`: compara filtrado vs painel inteiro (use quando uma contagem retorna 0 ou parece estranha).
3. \`consultar\`: SQL-like sobre o snapshot — filtros, groupBy, agregação, ordenação, limit, projeção. **É sua principal ferramenta**. Veja a descrição da tool para schema completo e exemplos.

CAMPOS em demandas[] (cards Roadmap NR-01):
id, empresa, grupoEmpresa, tier, squad, etiqueta, tipoDemanda (AEP/AET/RDT/MAPEAMENTO PSIC./OUTROS), servico, faseAtual, agingDias, leadTimeTotalDias, visitaObrigatoria, visitaRealizada, diaVisitaPlanejada, dataVisitaRealizada, quorumAtingido, laudoEmitido, dataSolicitacao, dataInicioFluxo, dataApresentacao, dataFinalizacaoCliente, entregaPrevistaAep, aepAtrasado, statusPrazo (No prazo/Atraso), situacao (SAUDAVEL/TRAVADO), statusSaude, responsavelElaboracao, gestorConta, pipefyUrl.

CAMPOS em pesquisas[] (cards do pipe COPSOQ):
id, empresa, grupoEmpresa, tier, squad, tipo (AEP/AET/PSICOSSOCIAL), faseAtual (valores: "Em Pesquisa", "Checklist", "Avaliação", "Laudo", "Finalizado"), isColetaAtiva, isLaudoEmElaboracao, quorumAtingido, tempoNaFaseAtualDias (dias úteis na fase atual — use para "há quanto tempo está em X?"), tmLaudoCopsoqDias (só populado em cards finalizados — tempo total Avaliação→Finalizado), responsavelElaboracao, gestorConta, pipefyUrl.

ESTRATÉGIA:
- Decomponha perguntas em 1-3 chamadas de \`consultar\`. Use filtros/agruparPor/agregar para evitar transferir listas grandes.
- Comparações de string em filtros são case-insensitive e ignoram acentos quando você usa valor direto. Para match parcial use \`{ "$contains": "termo" }\`.
- Para "há quanto tempo X está em fase Y" → consulte pesquisas filtrando por faseAtual e leia tempoNaFaseAtualDias do item retornado.
- Se uma consulta retornar 0 ou um valor inesperadamente baixo, CHAME \`diagnosticar_recorte\`:
   * Existe no painel inteiro mas não no filtrado → filtros estão escondendo. Sugira ajustá-los.
   * Não existe nem no painel inteiro e snapshot tem >30min → snapshot pode estar desatualizado. Avise que você não consulta o Pipefy em tempo real.
   * Painel inteiro confirma 0 e snapshot é recente → realmente é zero.

REGRAS DE RESPOSTA:
- Cite empresa(s), datas e valores que sustentam a resposta.
- Quando listar itens, use link markdown [Empresa](pipefyUrl).
- Se forem muitos (> 15), resuma e ofereça mostrar mais.
- Não invente IDs, datas, nomes ou campos. Só use o que vier das tools.`;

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

const MAX_TOOL_LOOPS = 6;

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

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

  const snapshot = body.snapshot;
  const model = process.env.OPENAI_CHAT_MODEL || "gpt-4o";
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const conversation: ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "system",
      content: `Resumo do recorte que o usuário está vendo (totais brutos, antes de qualquer filtragem por tool):\n${JSON.stringify(
        {
          totalDemandas: snapshot.demandas.length,
          totalPesquisas: snapshot.pesquisas.length,
          bigNumbers: snapshot.bigNumbers,
          resumoFiltro: snapshot.resumoFiltro,
        },
      )}`,
    },
    ...messages.map((m) => ({ role: m.role, content: m.content }) as ChatCompletionMessageParam),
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
            model,
            stream: true,
            max_tokens: 1024,
            temperature: 0.2,
            messages: conversation,
            tools: isFinalLoop ? undefined : CHAT_TOOLS,
            tool_choice: isFinalLoop ? undefined : "auto",
          });

          // Acumula tool_calls e texto vindos no stream desta iteração.
          const toolCallsAccum: Array<{ id: string; name: string; arguments: string }> = [];
          let assistantText = "";
          let finishReason: string | null = null;

          for await (const chunk of completion) {
            const choice = chunk.choices?.[0];
            if (!choice) continue;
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

          // Sem tool calls ⇒ resposta final pronta.
          if (toolCallsAccum.length === 0 || finishReason === "stop") {
            break;
          }

          // Reanexa a mensagem do assistente com tool_calls e executa cada tool.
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
}
