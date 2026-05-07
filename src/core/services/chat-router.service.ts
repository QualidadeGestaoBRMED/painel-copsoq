import OpenAI from "openai";

// Roteia cada pergunta para um modelo barato (simples) ou capaz (analítica).
// O custo da classificação (~200 tokens × gpt-4o-mini) é desprezível em relação à
// chamada principal — vale a pena para mandar perguntas factuais simples ao mini.

export type RouterDecision = {
  model: string;
  classification: "simples" | "analitica";
  reason: string;
};

const ROUTER_MODEL = "gpt-4o-mini";

const ROUTER_PROMPT = `Classifique a pergunta do usuário em UMA das categorias:
- "simples": lookup factual direto, contagem trivial, busca por uma empresa/card específico, perguntas de definição.
- "analitica": agregações, comparações, rankings, distribuições, raciocínio multi-passo, perguntas que exigem várias consultas.

Responda APENAS com a palavra "simples" ou "analitica". Sem explicações.`;

export async function classifyQuestion(
  client: OpenAI,
  question: string,
  historyMessageCount: number = 0,
): Promise<RouterDecision> {
  const fastModel = process.env.OPENAI_CHAT_MODEL_FAST || "gpt-4o-mini";
  const deepModel = process.env.OPENAI_CHAT_MODEL_DEEP || "gpt-4o";
  const override = process.env.OPENAI_CHAT_MODEL;

  // Override absoluto (debug): força um modelo específico, pula classificação.
  if (override) {
    return { model: override, classification: "analitica", reason: "override-env" };
  }

  // Heurística de follow-up: pergunta curta logo depois de outra geralmente
  // depende de contexto. O mini perde o fio em cadeias do tipo "desses, qual o mais X?".
  // Mandamos pro deep direto, sem nem chamar o classificador.
  const wordCount = question.trim().split(/\s+/).filter(Boolean).length;
  const isFollowup = historyMessageCount >= 2 && wordCount < 8;
  if (isFollowup) {
    return { model: deepModel, classification: "analitica", reason: "followup-curto" };
  }

  try {
    const completion = await client.chat.completions.create({
      model: ROUTER_MODEL,
      max_tokens: 5,
      temperature: 0,
      messages: [
        { role: "system", content: ROUTER_PROMPT },
        { role: "user", content: question.slice(0, 600) },
      ],
    });
    const raw = completion.choices?.[0]?.message?.content?.trim().toLowerCase() ?? "";
    if (raw.startsWith("anal")) {
      return { model: deepModel, classification: "analitica", reason: "router-classified" };
    }
    return { model: fastModel, classification: "simples", reason: "router-classified" };
  } catch {
    return { model: fastModel, classification: "simples", reason: "router-fallback" };
  }
}
