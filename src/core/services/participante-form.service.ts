// Regras puras do CRUD de participantes: validação do formulário, tradução do
// envelope de erro da API e montagem do PATCH parcial. Fica em `core/` para
// rodar igual no servidor (rotas BFF) e no client (formulário) e para ser
// testável sem HTTP.

import type {
  Participante,
  ParticipanteCanal,
  ParticipanteFieldError,
  ParticipanteInput,
  ParticipanteListItem,
  ParticipanteModalidade,
  ParticipanteNotificacao,
} from "@/src/types/participante";

// Quem carrega o status por canal: o item da listagem carrega, e o participante
// recém-salvo (resposta do POST/PATCH) não — daí os dois campos serem opcionais e
// a leitura passar sempre por `notificacoesDe`.
type ParticipanteComNotificacoes = {
  last_notification?: ParticipanteNotificacao[] | null;
};

export const PARTICIPANTE_CANAIS: ParticipanteCanal[] = ["email", "whatsapp"];

// Canal deixou de ser escolha do operador: é consequência do contato preenchido
// — e-mail habilita o canal e-mail, celular habilita o WhatsApp. Assim o painel
// nunca manda a combinação que a API recusa (canal sem o contato dele), e a tela
// só precisa mostrar o estado. O QR Code aparece na tela junto do e-mail, mas não
// é canal para a API: não existe no enum do contrato e não entra no payload.
export function canaisDeContato(values: ParticipanteFormValues): ParticipanteCanal[] {
  const canais: ParticipanteCanal[] = [];
  if (trimmed(values.email)) canais.push("email");
  if (trimmed(values.phone)) canais.push("whatsapp");
  return canais;
}

// E.164 exigido pela API — mesmo regex do contrato.
const E164 = /^\+[1-9]\d{1,14}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isParticipanteId(value: string | null | undefined): boolean {
  return UUID.test(String(value ?? "").trim());
}

// Estado do formulário: tudo string (é o que <input> devolve), convertido só na
// hora de montar o payload.
export type ParticipanteFormValues = {
  name: string;
  email: string;
  phone: string;
  document: string;
  ghe: string;
  sector: string;
  role: string;
};

export const EMPTY_PARTICIPANTE_FORM: ParticipanteFormValues = {
  name: "",
  email: "",
  phone: "",
  document: "",
  ghe: "",
  sector: "",
  role: "",
};

export function formValuesFromParticipante(participante: Participante): ParticipanteFormValues {
  return {
    name: participante.name ?? "",
    email: participante.email ?? "",
    phone: formatTelefone(participante.phone),
    document: formatDocumento(participante.document),
    ghe: participante.ghe === null || participante.ghe === undefined ? "" : String(participante.ghe),
    sector: participante.sector ?? "",
    role: participante.role ?? "",
  };
}

// Ajuda o operador em vez de deixar a API devolver 422: aceita telefone
// digitado do jeito brasileiro ("(11) 99999-9999") e devolve E.164. Se não der
// para reconhecer com segurança, devolve o que foi digitado — a validação
// abaixo aponta o erro em vez de mandar um palpite para a API.
export function normalizePhone(value: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const compact = raw.replace(/[\s()\-.]/g, "");
  if (compact.startsWith("+")) {
    // A máscara da tela já nasce com "+55", então um número pela metade
    // ("+55 (11) 999") chegaria aqui parecendo E.164 válido e passaria direto
    // para a API. Número brasileiro só vale com DDD + 8 ou 9 dígitos.
    const brasileiro = compact.match(/^\+55(\d+)$/);
    if (brasileiro && brasileiro[1].length !== 10 && brasileiro[1].length !== 11) return raw;
    return compact;
  }
  const digits = compact.replace(/\D/g, "");
  if (!digits) return raw;
  if (digits.length === 10 || digits.length === 11) return `+55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return `+${digits}`;
  return raw;
}

// Máscara de exibição do telefone: "+55 (11) 99999-9999". É **só UI** — o que
// sai para a API é o E.164 de `normalizePhone`, que ignora a pontuação.
//
// DDI explícito diferente de 55 passa intocado: a máscara brasileira não serve
// e o operador precisa poder colar um E.164 estrangeiro.
export function formatTelefone(value: string | null | undefined): string {
  const raw = String(value ?? "");
  if (!raw.trim()) return "";
  if (/^\s*\+(?!55)/.test(raw)) return raw.trim();

  const digits = raw.replace(/\D/g, "");
  // Só descarta o "55" da frente quando ele é claramente DDI: valor com "+"
  // (a própria máscara) ou mais dígitos do que um número local cabe. Assim
  // "55999998888" continua sendo DDD 55, não DDI + número torto.
  const semDdi = raw.trim().startsWith("+") || digits.length > 11 ? digits.replace(/^55/, "") : digits;
  const local = semDdi.slice(0, 11);
  // Sem dígito nenhum devolve o que veio, senão o operador não consegue apagar
  // o "+55 (" que a máscara acabou de escrever.
  if (!local) return raw;
  if (local.length <= 2) return `+55 (${local}`;

  const ddd = local.slice(0, 2);
  const numero = local.slice(2);
  // Celular tem 9 dígitos e começa com 9; fixo tem 8. Decidir o corte pelo
  // primeiro dígito evita o traço pular de lugar no meio da digitação.
  const corte = numero.startsWith("9") ? 5 : 4;
  return numero.length <= corte
    ? `+55 (${ddd}) ${numero}`
    : `+55 (${ddd}) ${numero.slice(0, corte)}-${numero.slice(corte)}`;
}

// `document` vai como a pessoa digitou (o contrato pede explicitamente para não
// sanitizar nem adivinhar CPF vs passaporte — quem detecta é a API).
function trimmed(value: string | undefined) {
  return String(value ?? "").trim();
}

// GHE é código de agrupamento, não quantidade: os aceitos são "1", "01", "1.1",
// "1.A", "1.1A", "01.1.B". Níveis separados por ponto; cada nível é dígitos, uma
// letra, ou dígitos seguidos de letra; o primeiro nível sempre começa em dígito.
// Não há limite de níveis de propósito — os exemplos param em três, mas recusar
// um quarto seria inventar uma regra que ninguém enunciou.
//
// O valor é texto do começo ao fim: "01" virando 1 perde o zero que identifica o
// grupo, e "1.A" não é número nenhum.
const GHE_FORMATO = /^\d+[A-Z]?(?:\.(?:\d+[A-Z]?|[A-Z]))*$/;

// Minúscula é digitação, não outro GHE: "1.a" e "1.A" apontam para o mesmo grupo,
// e deixar os dois entrarem criaria dois agrupamentos onde existe um.
export function normalizeGhe(value: string | null | undefined): string {
  return trimmed(String(value ?? "")).toUpperCase();
}

export function isGheValido(value: string) {
  return GHE_FORMATO.test(normalizeGhe(value));
}

export const GHE_MENSAGEM_INVALIDO =
  "GHE inválido. Use números e níveis separados por ponto, com letra opcional no fim: 1, 01, 1.1, 1.A, 1.1A, 01.1.B.";

// A API devolve o CPF só com dígitos ("12345678900"), que é ruim de ler e de
// conferir contra um documento na mão. Formata apenas o que é inequivocamente
// CPF: 11 dígitos e nenhuma letra. Passaporte, preview mascarado e valor de
// tamanho inesperado saem como vieram.
//
// É idempotente de propósito — `buildPatchPayload` usa isso para comparar
// documento, então reformatar não conta como alteração.
export function formatDocumento(value: string | null | undefined): string {
  const raw = trimmed(String(value ?? ""));
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 11 || /[a-z]/i.test(raw)) return raw;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

// Modalidade não é exposta pela API: inferimos pelo `identifier_type` de quem
// já está cadastrado. Lista vazia ⇒ desconhecida (document fica opcional e o
// 422 da API é a única fonte de verdade).
export function inferModalidade(participantes: ParticipanteListItem[]): ParticipanteModalidade {
  if (!participantes.length) return "desconhecida";
  const comDocumento = participantes.some(
    (item) => item.identifier_type === "cpf" || item.identifier_type === "passaporte",
  );
  return comDocumento ? "cpf" : "dt";
}

export type ParticipanteValidationOptions = {
  // No PATCH o campo ausente preserva o valor atual, então validar "faltou
  // contato" contra o formulário vazio puniria uma edição legítima.
  mode: "create" | "edit";
};

// Erros por campo, na mesma forma do 422 da API — a tela renderiza os dois
// casos com o mesmo componente.
export function validateParticipanteForm(
  values: ParticipanteFormValues,
  { mode }: ParticipanteValidationOptions,
): ParticipanteFieldError[] {
  const errors: ParticipanteFieldError[] = [];
  const name = trimmed(values.name);
  const email = trimmed(values.email);
  const phone = normalizePhone(values.phone);
  const document = trimmed(values.document);

  if (mode === "create" && !name) {
    errors.push({ field: "name", message: "Informe o nome do participante." });
  }
  // Lotação é obrigatória só na criação: no PATCH o campo ausente preserva o
  // valor atual, então cobrar aqui reprovaria uma edição legítima de outro
  // campo. A API aceita os três vazios — a exigência é do painel.
  if (mode === "create") {
    if (!trimmed(values.ghe)) {
      errors.push({ field: "ghe", message: "Informe o GHE." });
    }
    if (!trimmed(values.sector)) {
      errors.push({ field: "sector", message: "Informe o setor." });
    }
    if (!trimmed(values.role)) {
      errors.push({ field: "role", message: "Informe a função." });
    }
  }
  if (email && !EMAIL.test(email)) {
    errors.push({ field: "email", message: "E-mail inválido." });
  }
  if (phone && !E164.test(phone)) {
    errors.push({
      field: "phone",
      message: "Celular incompleto — informe DDD e número, ex.: +55 (11) 99999-9999.",
    });
  }
  // Contato NÃO é obrigatório: a API passou a aceitar participante sem e-mail e
  // sem celular, e ele entra no roster e no quórum normalmente — é o caso de quem
  // responde pelo QR Code, identificando-se pelo documento na entrada. Exigir
  // canal aqui reprovaria um cadastro que a API aceita.
  //
  // O que essa pessoa perde é o disparo: `channels` vem `[]`, e cada envio grava
  // `NOT_SENT` / `no_contact`, que é o que a tela exibe ao lado dos canais para
  // explicar por que ela nunca recebeu.
  // Documento é obrigatório em qualquer pesquisa — regra do painel, mais estrita
  // que a da API (que só cobra em campanha por CPF). Vale também na edição: sem
  // documento preenchido não há como salvar.
  if (!document) {
    errors.push({ field: "document", message: "Informe o documento (CPF ou passaporte)." });
  }
  if (trimmed(values.ghe) && !isGheValido(values.ghe)) {
    errors.push({ field: "ghe", message: GHE_MENSAGEM_INVALIDO });
  }

  return errors;
}

// Revalidação de um PATCH já montado (parcial): só o que veio no payload é
// checado — campo ausente preserva o valor atual, então exigir contato aqui
// reprovaria uma edição legítima de "sector".
export function validateParticipantePatch(payload: ParticipanteInput): ParticipanteFieldError[] {
  const errors: ParticipanteFieldError[] = [];
  if (payload.name !== undefined && !trimmed(payload.name)) {
    errors.push({ field: "name", message: "Informe o nome do participante." });
  }
  // null é apagar (contrato do PATCH), não valor inválido. String vazia sim é
  // inválida: a API responde 422 pedindo null explicitamente.
  if (payload.email !== undefined && payload.email !== null && !EMAIL.test(trimmed(payload.email))) {
    errors.push({ field: "email", message: "E-mail inválido." });
  }
  if (payload.phone !== undefined && payload.phone !== null && !E164.test(trimmed(payload.phone))) {
    errors.push({
      field: "phone",
      message: "Celular incompleto — informe DDD e número, ex.: +55 (11) 99999-9999.",
    });
  }
  if (payload.document !== undefined && !trimmed(payload.document)) {
    errors.push({ field: "document", message: "Informe o documento (CPF ou passaporte)." });
  }
  // Lista vazia é legítima: quem ficou sem contato fica sem canal, e é justamente
  // esse `channels: []` que precisa chegar junto do contato apagado — senão a API
  // vê canal pedido sem contato para sustentá-lo e devolve 422.
  if (payload.channels?.some((canal) => !PARTICIPANTE_CANAIS.includes(canal))) {
    errors.push({ field: "channels", message: "Canais inválidos." });
  }
  if (payload.ghe !== undefined && !isGheValido(payload.ghe)) {
    errors.push({ field: "ghe", message: GHE_MENSAGEM_INVALIDO });
  }
  return errors;
}

export function buildCreatePayload(values: ParticipanteFormValues): ParticipanteInput {
  const payload: ParticipanteInput = { name: trimmed(values.name), channels: canaisDeContato(values) };
  const email = trimmed(values.email);
  const phone = normalizePhone(values.phone);
  const document = trimmed(values.document);
  const ghe = normalizeGhe(values.ghe);
  const sector = trimmed(values.sector);
  const role = trimmed(values.role);
  if (email) payload.email = email;
  if (phone) payload.phone = phone;
  if (document) payload.document = document;
  if (ghe) payload.ghe = ghe;
  if (sector) payload.sector = sector;
  if (role) payload.role = role;
  return payload;
}

export type ParticipantePatch = {
  payload: ParticipanteInput;
  // Campos que o operador esvaziou e que o PATCH não consegue limpar: name,
  // document, ghe, sector e role. Para eles, null e ausente têm o mesmo efeito
  // (preservar) e string vazia é 422 — não existe apagar. A tela avisa em vez de
  // fingir que apagou.
  naoLimpaveis: string[];
  // Contatos que o operador esvaziou e que SERÃO apagados (email e phone aceitam
  // null como "apague"). Ficam separados dos não-limpáveis porque o aviso na tela
  // é o oposto: aqui a ação acontece, e é destrutiva.
  apagados: string[];
};

// Só o que mudou vai no PATCH — os três estados por campo do contrato: ausente
// preserva, valor grava, null apaga (só email e phone). Mandar o objeto inteiro
// apagaria contato sem o operador pedir, que é exatamente o que o contrato avisa.
export function buildPatchPayload(original: Participante, values: ParticipanteFormValues): ParticipantePatch {
  const payload: ParticipanteInput = {};
  const naoLimpaveis: string[] = [];

  const apagados: string[] = [];

  // E-mail sai da lista de texto comum: é o único campo string que aceita ser
  // apagado, e o caminho do apagar é diferente (manda null explícito).
  const texts: Array<{ field: "name" | "document" | "sector" | "role"; current: string | null }> = [
    { field: "name", current: original.name },
    { field: "document", current: original.document },
    { field: "sector", current: original.sector },
    { field: "role", current: original.role },
  ];

  for (const { field, current } of texts) {
    const next = trimmed(values[field]);
    if (!next) {
      if (trimmed(current ?? "")) naoLimpaveis.push(field);
      continue;
    }
    // Documento é comparado formatado dos dois lados: o formulário abre com a
    // máscara e a API guarda só dígitos, então a comparação literal acusaria
    // alteração em todo salvamento e reescreveria o campo sem motivo.
    const mudou =
      field === "document"
        ? formatDocumento(next) !== formatDocumento(current)
        : next !== trimmed(current ?? "");
    if (mudou) payload[field] = next;
  }

  // Contatos: esvaziar o campo apaga o dado na API (`null`). String vazia é 422
  // do outro lado, então nunca é enviada — o único jeito de limpar é o null.
  const email = trimmed(values.email);
  if (!email) {
    if (trimmed(original.email ?? "")) {
      payload.email = null;
      apagados.push("email");
    }
  } else if (email !== trimmed(original.email ?? "")) {
    payload.email = email;
  }

  const phone = normalizePhone(values.phone);
  if (!phone) {
    if (original.phone) {
      payload.phone = null;
      apagados.push("phone");
    }
  } else if (phone !== original.phone) {
    payload.phone = phone;
  }

  const ghe = normalizeGhe(values.ghe);
  if (!ghe) {
    if (original.ghe !== null && original.ghe !== undefined) naoLimpaveis.push("ghe");
  } else if (ghe !== normalizeGhe(original.ghe)) {
    payload.ghe = ghe;
  }

  // Canal acompanha o contato, mas só entra no PATCH quando o contato mudou nesta
  // edição — o PATCH manda só o que mudou, e cadastro antigo pode ter telefone com
  // o canal WhatsApp desligado. Reescrever isso ao salvar outro campo qualquer
  // alteraria um dado que o operador não tocou. Mexeu no contato: reconcilia.
  //
  // Lista vazia entra como qualquer outra: apagar o último contato TEM de mandar
  // `channels: []` junto, senão sobra na API um canal pedido sem contato para
  // sustentá-lo — o caso incoerente que ela recusa com 422 (apagar o telefone e
  // deixar `channels: ["whatsapp"]`). Comparar as strings já cobre isso; testar a
  // string nova por verdadeiro é que derrubava o caso vazio.
  const mexeuNoContato = payload.email !== undefined || payload.phone !== undefined;
  const canais = canaisDeContato(values);
  const currentChannels = [...(original.channels ?? [])].sort().join(",");
  const nextChannels = [...canais].sort().join(",");
  if (mexeuNoContato && nextChannels !== currentChannels) payload.channels = canais;

  return { payload, naoLimpaveis, apagados };
}

// ---------------------------------------------------------------------------
// Erros da API
// ---------------------------------------------------------------------------

type RawValidationItem = {
  loc?: unknown;
  msg?: unknown;
  ctx?: { error?: unknown } | null;
};

function fieldFromLoc(loc: unknown): string {
  if (!Array.isArray(loc)) return "_";
  // loc = ["body", "phone"] — o último elemento é o campo.
  const last = loc[loc.length - 1];
  return typeof last === "string" && last !== "body" ? last : "_";
}

function messageFromItem(item: RawValidationItem): string {
  // Validador customizado (`value_error`) traz o texto limpo em ctx.error; o
  // `msg` do Pydantic vem com o prefixo "Value error, ".
  const ctxError = item.ctx && typeof item.ctx.error === "string" ? item.ctx.error : "";
  if (ctxError) return ctxError;
  const msg = typeof item.msg === "string" ? item.msg : "";
  return msg.replace(/^Value error,\s*/i, "") || "Valor inválido.";
}

// Status da avaliação na API COPSOQ: só `em_andamento` aceita escrita. Os
// demais (`em_avaliacao`, `finalizado`, `arquivado`) são fases posteriores à
// coleta e `invalido` é card sem pesquisa válida — para o painel dá no mesmo:
// a pesquisa saiu da coleta e não aceita mais mudança de participante.
const STATUS_AVALIACAO_LABEL: Record<string, string> = {
  em_avaliacao: "em avaliação",
  finalizado: "finalizada",
  arquivado: "arquivada",
  invalido: "inválida",
};

// A recusa por status chega como "Avaliação 1323997823 não está em_andamento —
// não é possível atualizar participante": cita o id do card e o enum interno da
// API, e nenhum dos dois é acionável por quem opera o painel. O status atual
// costuma não vir na frase, então a mensagem genérica é a regra e a fase
// nomeada é bônus de quando a API a informa.
function traduzirStatusAvaliacao(detail: string): string | null {
  if (!/não est[áa]\s+em[_\s]?andamento/i.test(detail)) return null;
  const atual = Object.keys(STATUS_AVALIACAO_LABEL).find((status) =>
    new RegExp(`\\b${status}\\b`, "i").test(detail),
  );
  const fase = atual ? `já está ${STATUS_AVALIACAO_LABEL[atual]}` : "já seguiu para a próxima fase";
  return `Esta pesquisa ${fase} — não é mais possível incluir ou editar participantes.`;
}

// O documento fora de forma chega como "document CPF com 9 dígito(s) — o CPF tem
// 11 e os zeros à esquerda fazem parte dele; formate a coluna como Texto na
// planilha": nome de campo da API, placeholder de código e conselho de quem importa
// em lote (aqui o cadastro é um por um, não há coluna para formatar). Nada disso
// vira ação na tela, e a contagem de dígitos também não: o operador tem o documento
// na mão para conferir. Uma frase só, genérica, embaixo do campo.
const DOCUMENTO_INVALIDO = "Formato de documento inválido — confira o CPF ou passaporte.";

function traduzirDocumentoInvalido(detail: string): string | null {
  return /CPF com \d+ d[íi]gito/i.test(detail) ? DOCUMENTO_INVALIDO : null;
}

export type ParticipanteApiError = {
  status: number;
  // Mensagem apresentável ao usuário (detail string, `mensagem` do 422 ou fallback).
  message: string;
  fieldErrors: ParticipanteFieldError[];
};

// Traduz o corpo de erro da API COPSOQ (FastAPI) para algo que a tela consome
// direto. Cobre os dois formatos de 422: lista de validação e `detail` string
// (usado para "canal obrigatório" e "document obrigatório em campanha CPF").
// `body_recebido` é ignorado de propósito — nunca deve chegar ao usuário.
export function parseParticipanteApiError(status: number, body: unknown): ParticipanteApiError {
  const payload = (body ?? {}) as Record<string, unknown>;
  const detail = payload.detail;
  const fieldErrors: ParticipanteFieldError[] = Array.isArray(detail)
    ? (detail as RawValidationItem[]).map((item) => {
        const message = messageFromItem(item ?? {});
        return { field: fieldFromLoc(item?.loc), message: traduzirDocumentoInvalido(message) ?? message };
      })
    : [];

  // O `detail` da API vem em duas naturezas: array de erros de validação (já
  // virou fieldErrors acima) ou string livre. A string é escrita para quem conhece
  // o schema da API — no 404 ela cita a tabela `avaliacoes`, "importe ao menos um
  // participante em lote" e "endpoint", que não significam nada para quem opera o
  // painel. Nesse status usamos texto nosso; nos outros a string da API ainda é a
  // informação mais precisa que existe (ex.: o motivo exato de um 409), com uma
  // exceção: a recusa por status da avaliação, reescrita acima.
  const detailString = typeof detail === "string" ? detail : "";

  // A recusa do CPF vem como `detail` string, mas é erro de um campo: viraria só
  // banner no topo, longe do campo que precisa ser corrigido. Reescrita, ela entra
  // na lista de erros de campo e o banner passa a apontar para o destaque, como
  // no 422 campo a campo.
  const documentoInvalido = fieldErrors.length ? null : traduzirDocumentoInvalido(detailString);
  if (documentoInvalido) {
    return {
      status,
      message: "Verifique os campos destacados.",
      fieldErrors: [{ field: "document", message: documentoInvalido }],
    };
  }

  const mensagem =
    status === 404
      ? fallbackMessage(status, fieldErrors)
      : traduzirStatusAvaliacao(detailString) ||
        detailString ||
        (typeof payload.mensagem === "string" && payload.mensagem) ||
        fallbackMessage(status, fieldErrors);

  return { status, message: mensagem, fieldErrors };
}

function fallbackMessage(status: number, fieldErrors: ParticipanteFieldError[]): string {
  if (status === 422) {
    return fieldErrors.length
      ? "Verifique os campos destacados."
      : "Erro de validação do payload. Verifique os dados enviados.";
  }
  // 404 = a API não tem a avaliação desta pesquisa (as anteriores a 08/07/2026 não
  // têm essa base). A mensagem fica no efeito, sem explicar a causa: o motivo não
  // muda o que o operador pode fazer, e a atribuição erraria nos casos em que o
  // 404 vem de outra coisa.
  if (status === 404) return "Cadastro de participantes indisponível para esta pesquisa.";
  if (status === 429) return "Muitas requisições na API de participantes — aguarde um instante.";
  if (status >= 500) return "Erro interno da API de participantes.";
  return `Erro ${status} na API de participantes.`;
}

// ---------------------------------------------------------------------------
// Regras de bloqueio (§5 do contrato) — a tela desabilita em vez de deixar o
// usuário tomar 409.
// ---------------------------------------------------------------------------

const ROTULO_CANAL_CURTO: Record<ParticipanteCanal, string> = { email: "e-mail", whatsapp: "WhatsApp" };

export function motivoBloqueioEdicao(item: ParticipanteListItem): string | null {
  if (item.responded) return "Não é possível editar um participante que já respondeu.";
  if (!item.active) return "Participante excluído — Não aceita edição.";
  return null;
}

// "Excluir" é o nome da ação na tela; na API é desativar, e não existe reativar.
export function motivoBloqueioExclusao(item: ParticipanteListItem): string | null {
  if (item.responded) return "Já respondeu a pesquisa — não pode ser excluído.";
  if (!item.active) return "Já está excluído.";
  return null;
}

// Canal disponível é canal com contato: a listagem vem mascarada, mas o preview
// existir já diz que o dado está lá. Base do que o modal de envio oferece.
// Tipado pela forma, não pelo item da listagem: serve também para o participante
// que acabou de ser cadastrado, que ainda não passou pela listagem mascarada.
export function canaisDisponiveis(item: { email_preview: string | null; phone_preview: string | null }): ParticipanteCanal[] {
  const canais: ParticipanteCanal[] = [];
  if (trimmed(item.email_preview ?? "")) canais.push("email");
  if (trimmed(item.phone_preview ?? "")) canais.push("whatsapp");
  return canais;
}

// Fonte única do array de notificações. Ausente e vazio são casos diferentes e
// precisam continuar diferentes lá em cima: `null` = a API não informa,
// `[]` = nunca notificada.
export function notificacoesDe(item: ParticipanteComNotificacoes): ParticipanteNotificacao[] | null {
  const lista = item.last_notification;
  return Array.isArray(lista) ? lista : null;
}

// Chegou ao destino no que é observável: `DELIVERED` só existe no WhatsApp hoje,
// e no e-mail `SENT` é o teto — o Mandrill não emite evento de entrega no fluxo
// padrão. Tratar "não é DELIVERED" como falha pintaria de vermelho todo e-mail
// que funcionou.
const STATUS_RECEBIDO = new Set(["SENT", "DELIVERED"]);

// Ainda em curso: o provider aceitou e não respondeu. Não é recebido nem falho —
// não entra em nenhum lado do subfiltro.
const STATUS_EM_CURSO = new Set(["PENDING"]);

// Recusa registrada no canal: `REJECTED` é blocklist/descadastro, e os dois
// `blocked_by_*` são pedido da pessoa ou negativa do provedor. Por canal, porque
// alguém pode ter pedido para sair do e-mail e seguir aceitando WhatsApp.
const STATUS_RECUSA = new Set(["REJECTED"]);

// Frases inteiras, não fragmentos: montar aviso concatenando pedaços produzia
// linha com dois travessões e a causa repetida ("recusado pelo provedor — escale —
// a recusa é do provedor").
const FAILURE_RECUSA: Record<string, string> = {
  blocked_by_recipient: "a pessoa pediu para não receber mais por este canal",
  blocked_by_provider: "o provedor recusou o envio",
};

// Por que este canal recusou o último envio — `null` quando não recusou.
//
// **Isto avisa, não barra.** Sumir com o canal recusado do modal estava errado:
// `last_notification` descreve a mensagem que foi para o CONTATO ANTIGO. Quem
// corrige um WhatsApp errado e salva está trocando o destinatário, e barrar pela
// recusa do número velho tranca a tela justamente no caso que ela existe para
// resolver. Idem para quem se descadastrou e voltou a consentir por fora: quem
// sabe disso é o operador.
//
// `retriable` não entra na decisão em lugar nenhum. Ele diz se a MENSAGEM anterior
// valeria a pena repetir como estava, e essa resposta deixa de valer no instante
// em que o contato muda — que é o instante em que este painel dispara.
export function recusaDoCanal(notificacao: ParticipanteNotificacao): string | null {
  const motivo = FAILURE_RECUSA[notificacao.failure_code ?? ""];
  if (motivo) return motivo;
  if (STATUS_RECUSA.has(notificacao.status)) return "o canal está descadastrado";
  return null;
}

// Canais com contato cadastrado cuja última mensagem foi recusada. Alimenta o
// aviso do modal de envio — o canal continua marcável.
export function canaisComRecusa(
  item: ParticipanteComNotificacoes & { email_preview: string | null; phone_preview: string | null },
): Array<{ canal: ParticipanteCanal; motivo: string }> {
  const notificacoes = notificacoesDe(item) ?? [];
  const disponiveis = canaisDisponiveis(item);
  return notificacoes
    .filter((n): n is ParticipanteNotificacao & { channel: ParticipanteCanal } =>
      disponiveis.includes(n.channel as ParticipanteCanal),
    )
    .map((n) => ({ canal: n.channel, motivo: recusaDoCanal(n) }))
    .filter((entrada): entrada is { canal: ParticipanteCanal; motivo: string } => Boolean(entrada.motivo));
}

export function motivoBloqueioEnvio(item: ParticipanteListItem): string | null {
  if (item.responded) return "Já respondeu a pesquisa — não há convite para enviar.";
  if (!item.active) return "Participante excluído — não recebe mais disparo.";
  if (!canaisDisponiveis(item).length) return "Sem e-mail e sem celular — não há canal para enviar.";
  // Recusa anterior não entra aqui: ela vale para o contato que estava cadastrado
  // quando a mensagem saiu, e quem abre esta tela pode ter acabado de trocá-lo. O
  // modal avisa, e a decisão é do operador.
  return null;
}

// ---------------------------------------------------------------------------
// Filtro/ordenação: a listagem vem inteira, sem paginação nem busca — é
// responsabilidade do cliente.
// ---------------------------------------------------------------------------

// Excluído não é um recorte oferecido: quem foi excluído sai da tela por
// completo (`filterParticipantes` derruba antes de qualquer filtro). "Todos" é
// todos os que existem para o operador.
export type ParticipanteFiltro = "todos" | "respondidos" | "pendentes";

// Subfiltro de "Não Respondeu": separa quem já foi convidado de quem nunca
// recebeu nada — são duas ações diferentes (cobrar vs. disparar o primeiro convite).
export type ParticipanteFiltroEnvio = "todos" | "receberam" | "nao-receberam";

// Único ponto que sabe de onde sai "quantos envios já foram feitos" — ordens que
// alcançaram a pessoa, já contadas por ela do lado da API. `null` = a API não
// informou. Isto responde "quantas vezes tentamos", e só isso: quem responde
// "chegou?" é `recebeuConvite`, que olha o status por canal.
// O que as leituras de envio precisam saber de uma pessoa. `responded` entra
// como opcional porque nem todo chamador é um item da listagem — mas onde ele
// existe, MANDA: responder é a única prova direta de que a mensagem chegou, e
// ela não depende de a API ter registrado o disparo.
type ParticipanteComEnvio = ParticipanteComNotificacoes & {
  invites_sent?: number | null;
  responded?: boolean;
  // `false` = a API não tem dado suficiente para afirmar "recebeu"/"não
  // recebeu" desta pessoa (avaliação anterior ao rastreio de notificação, sem
  // nenhum registro). Ausente ou `true` = confiável, comportamento de sempre.
  coverage_reliable?: boolean;
};

export function contagemEnvios(item: { invites_sent?: number | null }): number | null {
  const total = item.invites_sent;
  return typeof total === "number" && Number.isFinite(total) ? Math.max(0, Math.trunc(total)) : null;
}

// Nunca saiu mensagem nenhuma para esta pessoa. Diferente de "não recebeu": quem
// levou um bounce recebeu tentativa, e o que falta ali é corrigir o contato; aqui
// não há o que corrigir, falta disparar.
//
// `false` também quando não sabemos — a tela não afirma "nunca enviamos" sem dado.
export function nuncaHouveEnvio(item: ParticipanteComEnvio): boolean {
  // Responder é prova de recebimento — ninguém responde uma pesquisa que não
  // recebeu. Vale mais que o contador e que o status por canal, e por isso vem
  // antes dos dois: a resposta é fato observado, enquanto `invites_sent: 0` e
  // `last_notification: []` são ausência de REGISTRO, que campanha disparada
  // antes de a API rastrear notificação também produz.
  if (item.responded) return false;
  const envios = contagemEnvios(item);
  // O contador é a fonte melhor: a API já descarta do total a rodada que não
  // produziu mensagem em canal nenhum, então `0` é "nunca saiu nada" e `> 0`
  // desmente qualquer NOT_SENT que esteja no último status.
  if (envios !== null) return envios === 0;
  const notificacoes = notificacoesDe(item);
  if (!notificacoes) return false;
  // Sem contador, o que resta é o status: lista vazia é "nunca notificada", e
  // NOT_SENT em todo canal é tentativa que não virou mensagem.
  return notificacoes.every((n) => n.status === "NOT_SENT");
}

// Recebeu = alguma mensagem chegou onde é observável, não "alguma ordem saiu".
// A diferença não é acadêmica: `invites_sent` conta a ordem de disparo que
// produziu mensagem, inclusive a que voltou com endereço inexistente. Decidir por
// ele jogava quem levou bounce em "Receberam" e, pior, tirava essa pessoa de "Não
// receberam" — o recorte que o painel abre por padrão, justamente o que deveria
// mostrar quem precisa de atenção.
//
// `null` continua sendo "não sei", e não entra em nenhum dos dois lados: afirmar
// "não recebeu" sem dado é inventar, e é justamente quem precisa de disparo.
export function recebeuConvite(item: ParticipanteComEnvio): boolean | null {
  // Mesma prova, mesma precedência: quem respondeu recebeu, e nenhum silêncio da
  // trilha de notificações desmente isso.
  if (item.responded) return true;
  // A API está dizendo que não tem dado suficiente sobre ESTA pessoa —
  // avaliação de antes do rastreio de notificação, sem nenhum registro. `null`
  // é o mesmo "cedo para dizer" de quem só tem coisa em curso: fora dos dois
  // lados do subfiltro, sem afirmar "não recebeu" sobre um caso que pode muito
  // bem ter recebido.
  if (item.coverage_reliable === false) return null;
  const notificacoes = notificacoesDe(item);
  if (notificacoes) {
    // Lista vazia é fato, não ausência: o contrato diz "nunca notificada".
    if (!notificacoes.length) return false;
    if (notificacoes.some((n) => STATUS_RECEBIDO.has(n.status))) return true;
    // Sobrou só coisa em curso: ainda não é "não recebeu", é cedo para dizer.
    if (notificacoes.every((n) => STATUS_EM_CURSO.has(n.status))) return null;
    return false;
  }
  // Enquanto a API não mandar o status por canal, o contador é o que há. Degrada
  // para o comportamento antigo em vez de esvaziar o subfiltro.
  const total = contagemEnvios(item);
  return total === null ? null : total > 0;
}

// ---------------------------------------------------------------------------
// Por que não chegou, por canal. É o que faz "Não receberam" ser acionável: "não
// recebeu" por falta de disparo e "não recebeu" porque o e-mail não existe pedem
// ações opostas, e o recorte sozinho só diz que existe um problema.
//
// Mora no formulário, ao lado dos canais — não na linha da listagem. A causa só
// interessa a quem parou naquela pessoa para fazer algo a respeito, e ali o
// operador está a um campo de distância de corrigir o contato que falhou.
// ---------------------------------------------------------------------------

// Rótulo curto por código de falha. `failure_message` da API vem primeiro quando
// existe (é texto de operador, escrito na borda a partir do próprio código); este
// mapa é o fallback quando ela vem nula.
// Escritas para completar "não chegou: …", em português de gente. São o fallback:
// quando a API manda `failure_message`, o texto dela vem primeiro.
const ROTULO_FAILURE_CODE: Record<string, string> = {
  invalid_address: "o endereço não existe",
  mailbox_unavailable: "a caixa de e-mail está indisponível",
  blocked_by_recipient: "a pessoa pediu para não receber",
  blocked_by_provider: "o provedor recusou o envio",
  expired: "a janela de resposta do WhatsApp expirou",
  no_contact: "não há contato cadastrado para este canal",
  channel_unavailable: "o canal estava indisponível",
  transport_error: "houve falha de conexão no envio",
};

// O que o operador faz com isso. Sai do contrato (coluna "o que oferecer"), e é o
// motivo de existirem três falhas separadas em vez de um "falhou" genérico.
// Frase própria, no imperativo, que NÃO repete a causa — a causa já foi dita na
// oração anterior. Sem travessão dentro: o template já usa a pontuação, e um
// travessão aqui virava corrente de travessões na tela. Nada de "escale", que é
// jargão de suporte e não diz para quem.
const ACAO_FAILURE_CODE: Record<string, string> = {
  invalid_address: "Corrija o contato no cadastro e tente reenviar.",
  mailbox_unavailable: "Tente novamente mais tarde.",
  blocked_by_recipient: "A pessoa configurou para sair da lista.",
  blocked_by_provider: "Avise o time responsável pela pesquisa.",
  expired: "Tente reenviar.",
  no_contact: "Preencha o contato no cadastro.",
  channel_unavailable: "Foi problema do servidor. Tente novamente mais tarde.",
  transport_error: "Tente reenviar.",
};

// Fallback quando não há código: mostra o status e não inventa causa, que é o que
// o contrato pede para o caso "falhou, não sabemos classificar".
// Último recurso, quando o provedor não deixou motivo legível: diz o status em
// palavras e admite que a causa não veio, em vez de inventar uma.
const ROTULO_STATUS: Record<string, string> = {
  NOT_SENT: "não houve tentativa",
  PENDING: "ainda sem confirmação",
  SENT: "enviado",
  DELIVERED: "entregue",
  TEMPORARY_FAILURE: "falha temporária, sem motivo informado",
  PERMANENT_FAILURE: "falha permanente, sem motivo informado",
  REJECTED: "o canal está descadastrado",
};

function rotuloDoCanal(canal: string): string {
  return ROTULO_CANAL_CURTO[canal as ParticipanteCanal] ?? canal;
}

// Causa e conduta de um código de falha, para quem tem o código mas não o item
// de `last_notification` de onde `causasDeEnvio` parte. É o caso do histórico:
// o evento de lá traz `failure_code` solto, com o mesmo vocabulário, e precisa
// exatamente destas frases — mapa de código para texto existe um só no painel,
// senão a mesma falha é descrita de dois jeitos em duas telas.
export function causaDoFailureCode(
  code: string | null | undefined,
): { causa: string; acao: string | null } | null {
  const chave = String(code ?? "");
  const causa = ROTULO_FAILURE_CODE[chave];
  return causa ? { causa, acao: ACAO_FAILURE_CODE[chave] ?? null } : null;
}

export type CausaEnvio = {
  canal: string;
  rotuloCanal: string;
  // Curto, para caber na linha do aviso.
  causa: string;
  // O que o operador faz a respeito; `null` quando o código não é conhecido — o
  // contrato pede para mostrar o status e não inventar causa nem conduta.
  acao: string | null;
};

// Uma entrada por canal cuja última mensagem não chegou. Vazio = nada a explicar:
// chegou, está em curso, ou nunca houve tentativa neste canal.
export function causasDeEnvio(item: ParticipanteComNotificacoes): CausaEnvio[] {
  const notificacoes = notificacoesDe(item) ?? [];
  return notificacoes
    .filter((n) => !STATUS_RECEBIDO.has(n.status) && !STATUS_EM_CURSO.has(n.status))
    .map((n) => ({
      canal: n.channel,
      rotuloCanal: rotuloDoCanal(n.channel),
      // Sem pontuação no fim: o texto da API às vezes vem com ponto, às vezes não,
      // e quem fecha a frase é o template — senão sai "não existe.. Corrija".
      causa: (
        trimmed(n.failure_message ?? "") ||
        ROTULO_FAILURE_CODE[n.failure_code ?? ""] ||
        ROTULO_STATUS[n.status] ||
        n.status
      ).replace(/[.;:\s]+$/, ""),
      acao: ACAO_FAILURE_CODE[n.failure_code ?? ""] ?? null,
    }));
}

// A tela só oferece o subfiltro quando a informação existe para alguém — senão
// seriam dois botões que esvaziam a lista sem explicação.
export function envioConhecido(items: ParticipanteComEnvio[]): boolean {
  // Só entra na conta quem o subfiltro pode recortar. Ele vive sob "Não
  // Respondeu", então quem respondeu está fora dele — e, desde que a resposta
  // passou a valer como prova de recebimento, contá-lo aqui ligaria o subfiltro
  // em toda pesquisa com uma resposta sequer, inclusive naquelas em que a API
  // não informa nada sobre quem ainda falta. Os dois botões apareceriam
  // habilitados para esvaziar a lista sem explicação.
  return items.some((item) => !item.responded && recebeuConvite(item) !== null);
}

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// Ordem alfabética pelo nome: a API devolve na ordem de importação, que não
// ajuda quem procura uma pessoa. Comparação com locale pt-BR e `sensitivity:
// base` para acento e caixa não separarem nomes iguais ("Ávila" perto de
// "Avila"). Quem está sem nome vai para o fim — não há por que ocupar o topo.
function compareByName(a: ParticipanteListItem, b: ParticipanteListItem) {
  const nameA = (a.name ?? "").trim();
  const nameB = (b.name ?? "").trim();
  if (!nameA || !nameB) return nameA ? -1 : nameB ? 1 : 0;
  return nameA.localeCompare(nameB, "pt-BR", { sensitivity: "base" });
}

export function filterParticipantes(
  items: ParticipanteListItem[],
  {
    busca,
    filtro,
    envio = "todos",
  }: { busca: string; filtro: ParticipanteFiltro; envio?: ParticipanteFiltroEnvio },
): ParticipanteListItem[] {
  const termo = normalizeSearch(busca);
  return items
    .filter((item) => {
      if (envio !== "todos") {
        const recebeu = recebeuConvite(item);
        if (envio === "receberam" ? recebeu !== true : recebeu !== false) return false;
      }
      // Excluído nunca aparece, em nenhum filtro: a API mantém o registro (não há
      // reativar), mas para o painel a pessoa saiu da campanha.
      if (!item.active) return false;
      if (filtro === "respondidos" && !item.responded) return false;
      if (filtro === "pendentes" && item.responded) return false;
      if (!termo) return true;
      const haystack = [
        item.name,
        item.sector,
        item.role,
        item.email_preview,
        item.phone_preview,
        item.document_preview,
        item.ghe === null || item.ghe === undefined ? "" : `ghe ${item.ghe}`,
      ]
        .filter(Boolean)
        .map((value) => normalizeSearch(String(value)))
        .join(" ");
      return haystack.includes(termo);
    })
    .sort(compareByName);
}

// Conta só quem a tela mostra: excluído não entra nem no total, senão o cabeçalho
// contaria gente que a lista não tem como exibir.
export function resumoParticipantes(items: ParticipanteListItem[]) {
  return items
    .filter((item) => item.active)
    .reduce(
      (acc, item) => ({
        total: acc.total + 1,
        respondidos: acc.respondidos + (item.responded ? 1 : 0),
      }),
      { total: 0, respondidos: 0 },
    );
}
