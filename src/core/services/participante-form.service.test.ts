import { describe, expect, it } from "vitest";

import {
  buildCreatePayload,
  buildPatchPayload,
  canaisDeContato,
  envioConhecido,
  filterParticipantes,
  formatDocumento,
  formatTelefone,
  formValuesFromParticipante,
  inferModalidade,
  isGheValido,
  canaisComRecusa,
  canaisDisponiveis,
  contagemEnvios,
  motivoBloqueioEdicao,
  motivoBloqueioEnvio,
  motivoBloqueioExclusao,
  normalizePhone,
  nuncaHouveEnvio,
  parseParticipanteApiError,
  recebeuConvite,
  causasDeEnvio,
  resumoParticipantes,
  validateParticipanteForm,
  validateParticipantePatch,
  type ParticipanteFormValues,
} from "@/src/core/services/participante-form.service";
import type { Participante, ParticipanteListItem } from "@/src/types/participante";

const form = (overrides: Partial<ParticipanteFormValues> = {}): ParticipanteFormValues => ({
  name: "Maria Silva",
  email: "maria@empresa.com",
  phone: "",
  document: "",
  ghe: "1",
  sector: "Produção",
  role: "Operadora",
  ...overrides,
});

const participante = (overrides: Partial<Participante> = {}): Participante => ({
  id: "3f2b1c44-0000-4000-8000-000000000000",
  avaliacao_id: 1234,
  identifier_type: "cpf",
  name: "Maria Silva",
  document: "12345678900",
  email: "maria@empresa.com",
  phone: "+5511999999999",
  ghe: "1",
  sector: "Produção",
  role: "Operadora",
  channels: ["email", "whatsapp"],
  active: true,
  created_at: "2026-08-03T12:00:00Z",
  updated_at: null,
  ...overrides,
});

const listItem = (overrides: Partial<ParticipanteListItem> = {}): ParticipanteListItem => ({
  id: "3f2b1c44-0000-4000-8000-000000000000",
  avaliacao_id: 1234,
  identifier_type: "dt",
  name: "Maria Silva",
  email_preview: "m***@empresa.com",
  phone_preview: "***9999",
  document_preview: null,
  ghe: "1",
  sector: "Produção",
  role: "Operadora",
  channels: ["email"],
  active: true,
  responded: false,
  created_at: "2026-08-03T12:00:00Z",
  ...overrides,
});

describe("normalizePhone", () => {
  it("converte telefone brasileiro digitado com máscara para E.164", () => {
    expect(normalizePhone("(11) 99999-9999")).toBe("+5511999999999");
    expect(normalizePhone("5511999999999")).toBe("+5511999999999");
  });

  it("preserva o que já vem em E.164 e devolve o original quando não reconhece", () => {
    expect(normalizePhone("+5511999999999")).toBe("+5511999999999");
    expect(normalizePhone("11999")).toBe("11999");
  });

  it("limpa a pontuação da máscara da tela", () => {
    expect(normalizePhone("+55 (11) 99999-9999")).toBe("+5511999999999");
    expect(normalizePhone("+55 (11) 3333-4444")).toBe("+551133334444");
  });

  it("recusa brasileiro pela metade em vez de mandar E.164 curto para a API", () => {
    // Sem isso a máscara ("+55 (11) 999") viraria "+5511999" e passaria no E.164.
    expect(normalizePhone("+55 (11) 999")).toBe("+55 (11) 999");
  });

  it("não mexe em DDI estrangeiro", () => {
    expect(normalizePhone("+351912345678")).toBe("+351912345678");
  });
});

describe("formatTelefone", () => {
  it("monta a máscara conforme o operador digita", () => {
    expect(formatTelefone("")).toBe("");
    expect(formatTelefone("1")).toBe("+55 (1");
    // Sem ")" com 2 dígitos: é o que permite apagar o DDD de volta.
    expect(formatTelefone("11")).toBe("+55 (11");
    expect(formatTelefone("+55 (11")).toBe("+55 (11");
    expect(formatTelefone("+55 (119")).toBe("+55 (11) 9");
    expect(formatTelefone("+55 (11) 99999999")).toBe("+55 (11) 99999-999");
    expect(formatTelefone("+55 (11) 999999999")).toBe("+55 (11) 99999-9999");
  });

  it("corta em 4 no fixo e em 5 no celular, sem o traço pular de lugar", () => {
    expect(formatTelefone("1133334444")).toBe("+55 (11) 3333-4444");
    expect(formatTelefone("11999999999")).toBe("+55 (11) 99999-9999");
  });

  it("é idempotente e entende o E.164 que vem da API", () => {
    expect(formatTelefone("+5511999999999")).toBe("+55 (11) 99999-9999");
    expect(formatTelefone("+55 (11) 99999-9999")).toBe("+55 (11) 99999-9999");
    expect(formatTelefone(null)).toBe("");
  });

  it("trata 55 como DDD quando não é DDI", () => {
    // 11 dígitos = número local: o 55 da frente é DDD de Santa Maria/RS.
    expect(formatTelefone("55999998888")).toBe("+55 (55) 99999-8888");
    // 13 dígitos = E.164 sem o "+": aí o 55 é DDI.
    expect(formatTelefone("5511999999999")).toBe("+55 (11) 99999-9999");
  });

  it("deixa DDI estrangeiro intocado", () => {
    expect(formatTelefone("+351912345678")).toBe("+351912345678");
  });
});

describe("formatDocumento", () => {
  it("põe máscara no CPF que a API devolve só com dígitos", () => {
    expect(formatDocumento("12345678900")).toBe("123.456.789-00");
  });

  it("é idempotente e não mexe em passaporte, preview mascarado nem vazio", () => {
    expect(formatDocumento("123.456.789-00")).toBe("123.456.789-00");
    expect(formatDocumento("AB1234567")).toBe("AB1234567");
    expect(formatDocumento("***.***.789-00")).toBe("***.***.789-00");
    expect(formatDocumento(null)).toBe("");
  });
});

describe("validateParticipanteForm", () => {
  it("exige nome na criação", () => {
    const errors = validateParticipanteForm(form({ name: "  " }), { mode: "create" });
    expect(errors.map((error) => error.field)).toContain("name");
  });

  // A API passou a aceitar participante sem contato: ele entra no roster e no
  // quórum, e responde pelo QR Code identificando-se pelo documento. Exigir canal
  // aqui reprovava um cadastro válido.
  it("aceita cadastro sem e-mail e sem celular", () => {
    const semContato = form({ email: "", phone: "", document: "529.982.247-25" });
    expect(validateParticipanteForm(semContato, { mode: "create" })).toEqual([]);
    // Sem contato não há canal a habilitar, e `[]` é o que a API espera receber.
    expect(buildCreatePayload(semContato).channels).toEqual([]);
  });

  it("recusa telefone fora do E.164 mesmo após normalizar", () => {
    const errors = validateParticipanteForm(form({ phone: "11999" }), { mode: "create" });
    expect(errors.some((error) => error.field === "phone")).toBe(true);
  });

  it("exige documento em qualquer pesquisa, na criação e na edição", () => {
    const criando = validateParticipanteForm(form({ document: "" }), { mode: "create" });
    expect(criando.some((error) => error.field === "document")).toBe(true);

    const editando = validateParticipanteForm(form({ document: "  " }), { mode: "edit" });
    expect(editando.some((error) => error.field === "document")).toBe(true);

    const preenchido = validateParticipanteForm(form({ document: "12345678900" }), { mode: "create" });
    expect(preenchido.some((error) => error.field === "document")).toBe(false);
  });

  it("exige GHE, setor e função na criação, mas não na edição", () => {
    const vazios = { ghe: "", sector: "", role: "  " };
    const criando = validateParticipanteForm(form(vazios), { mode: "create" });
    expect(criando.map((error) => error.field)).toEqual(expect.arrayContaining(["ghe", "sector", "role"]));

    // No PATCH campo ausente preserva o valor atual — cobrar aqui reprovaria
    // uma edição legítima de outro campo.
    const editando = validateParticipanteForm(form({ ...vazios, document: "12345678900" }), { mode: "edit" });
    expect(editando.map((error) => error.field)).not.toContain("ghe");
    expect(editando.map((error) => error.field)).not.toContain("sector");
    expect(editando.map((error) => error.field)).not.toContain("role");
  });

});

describe("canaisDeContato", () => {
  // Canal não é escolha: sai do contato preenchido. Não sobra combinação para a
  // API recusar (canal sem o contato dele).
  it("deriva o canal do contato preenchido", () => {
    expect(canaisDeContato(form({ phone: "" }))).toEqual(["email"]);
    expect(canaisDeContato(form({ email: "", phone: "(11) 99999-9999" }))).toEqual(["whatsapp"]);
    expect(canaisDeContato(form({ phone: "(11) 99999-9999" }))).toEqual(["email", "whatsapp"]);
    expect(canaisDeContato(form({ email: " ", phone: "  " }))).toEqual([]);
  });
});

describe("buildCreatePayload", () => {
  it("manda só campo preenchido e converte GHE para número", () => {
    const payload = buildCreatePayload(form({ phone: "(11) 99999-9999", sector: "  ", document: "123.456.789-00" }));
    expect(payload).toEqual({
      name: "Maria Silva",
      // e-mail e celular preenchidos ⇒ os dois canais.
      channels: ["email", "whatsapp"],
      email: "maria@empresa.com",
      phone: "+5511999999999",
      // documento vai como digitado — a API detecta CPF vs passaporte.
      document: "123.456.789-00",
      ghe: "1",
      role: "Operadora",
    });
  });
});

describe("GHE", () => {
  const ACEITOS = ["1", "01", "1.1", "1.A", "1.1A", "01.1.B"];

  it("aceita os formatos do contrato", () => {
    for (const ghe of ACEITOS) {
      expect(isGheValido(ghe)).toBe(true);
      // Formulário completo: o que sobrar de erro é do GHE, e não deve sobrar nada.
      expect(validateParticipanteForm(form({ ghe, document: "12345678900" }), { mode: "create" })).toEqual([]);
    }
  });

  it("preserva o zero à esquerda e a letra no payload", () => {
    // O ponto do campo ser texto: Number("01") é 1 e Number("01.1.B") é NaN.
    expect(buildCreatePayload(form({ ghe: "01" })).ghe).toBe("01");
    expect(buildCreatePayload(form({ ghe: "01.1.B" })).ghe).toBe("01.1.B");
  });

  it("normaliza caixa e espaço, e não conta isso como alteração", () => {
    expect(buildCreatePayload(form({ ghe: " 1.a " })).ghe).toBe("1.A");
    // Abrir a edição e salvar não pode reescrever o GHE só pela caixa digitada.
    const { payload } = buildPatchPayload(
      participante({ ghe: "1.A" }),
      form({ phone: "+5511999999999", document: "12345678900", ghe: "1.a" }),
    );
    expect(payload.ghe).toBeUndefined();
  });

  it("recusa o que não é código de agrupamento", () => {
    for (const ghe of ["A", "A.1", "1.", ".1", "1..2", "1-A", "1.AB", "1 A", "1,1"]) {
      expect(isGheValido(ghe)).toBe(false);
      expect(validateParticipanteForm(form({ ghe }), { mode: "create" }).map((e) => e.field)).toContain("ghe");
    }
  });

  it("revalida o payload já montado com a mesma regra", () => {
    expect(validateParticipantePatch({ ghe: "01.1.B" })).toEqual([]);
    expect(validateParticipantePatch({ ghe: "1-A" }).map((e) => e.field)).toEqual(["ghe"]);
  });
});

describe("buildPatchPayload", () => {
  // Formulário espelhando o GET unitário: é assim que a tela de edição abre.
  const formDoOriginal = (overrides: Partial<ParticipanteFormValues> = {}) =>
    form({ phone: "+5511999999999", document: "12345678900", ...overrides });

  it("envia apenas o que mudou", () => {
    const original = participante();
    const { payload } = buildPatchPayload(original, formDoOriginal({ sector: "Logística" }));
    expect(payload).toEqual({ sector: "Logística" });
  });

  it("não tenta limpar campo esvaziado e reporta o que foi ignorado", () => {
    const original = participante();
    const { payload, naoLimpaveis } = buildPatchPayload(original, formDoOriginal({ sector: "", role: "" }));
    expect(payload).toEqual({});
    expect(naoLimpaveis).toEqual(["sector", "role"]);
  });

  it("aponta GHE esvaziado como não limpável, mas apaga o telefone", () => {
    const original = participante();
    const { payload, naoLimpaveis, apagados } = buildPatchPayload(
      original,
      formDoOriginal({ ghe: "", phone: "" }),
    );
    // GHE não tem como ser apagado na API; telefone tem, via null explícito — e
    // apagar o telefone desliga o canal WhatsApp junto.
    expect(payload).toEqual({ phone: null, channels: ["email"] });
    expect(naoLimpaveis).toEqual(["ghe"]);
    expect(apagados).toEqual(["phone"]);
  });

  // Os três estados por campo do contrato do PATCH: ausente preserva, valor
  // grava, null apaga — e null só existe para email e phone.
  it("manda null para apagar o contato que o operador esvaziou", () => {
    const original = participante({ email: "maria@empresa.com", phone: "+5511999999999" });
    const { payload, apagados } = buildPatchPayload(original, formDoOriginal({ email: "", phone: "" }));
    // `channels: []` vai junto e é obrigatório: sem isso sobra na API canal pedido
    // sem contato para sustentá-lo, e ela recusa o PATCH inteiro com 422.
    expect(payload).toEqual({ email: null, phone: null, channels: [] });
    expect(apagados).toEqual(["email", "phone"]);
  });

  it("nunca envia string vazia num contato (a API responde 422 pedindo null)", () => {
    const original = participante({ email: "maria@empresa.com", phone: "+5511999999999" });
    const { payload } = buildPatchPayload(original, formDoOriginal({ email: "   ", phone: "   " }));
    expect(payload.email).toBeNull();
    expect(payload.phone).toBeNull();
    expect(Object.values(payload)).not.toContain("");
  });

  // O contrato avisa que mandar o objeto inteiro apaga contato sem querer. Campo
  // que já estava vazio não vira null: não há o que apagar e o PATCH não deve
  // carregar a chave.
  it("não manda null para contato que já estava vazio", () => {
    const original = participante({ email: null, phone: null });
    const { payload, apagados } = buildPatchPayload(original, formDoOriginal({ email: "", phone: "" }));
    expect(payload).toEqual({});
    expect(apagados).toEqual([]);
  });

  it("troca de contato continua indo como valor, não como null", () => {
    const original = participante({ phone: "+5511999999999" });
    const { payload, apagados } = buildPatchPayload(original, formDoOriginal({ phone: "+55 31 98888-7777" }));
    expect(payload).toEqual({ phone: "+5531988887777" });
    expect(apagados).toEqual([]);
  });

  it("não trata a máscara do CPF como alteração", () => {
    const original = participante({ document: "12345678900" });
    // É assim que a tela de edição abre: o formulário recebe o CPF formatado.
    const values = formValuesFromParticipante(original);
    expect(values.document).toBe("123.456.789-00");
    expect(buildPatchPayload(original, values).payload).toEqual({});

    const trocado = buildPatchPayload(original, { ...values, document: "98765432100" });
    expect(trocado.payload).toEqual({ document: "98765432100" });
  });

  it("reconcilia o canal só quando o contato mudou nesta edição", () => {
    // Cadastro antigo: tem telefone, mas o canal WhatsApp está desligado.
    const legado = participante({ channels: ["email"] });
    // Editar outro campo não mexe em canal — o operador não tocou no contato.
    expect(buildPatchPayload(legado, formDoOriginal({ sector: "Logística" })).payload.channels).toBeUndefined();
    // Trocar o telefone reconcilia: contato preenchido ⇒ canal ativo.
    expect(buildPatchPayload(legado, formDoOriginal({ phone: "+5511988887777" })).payload.channels).toEqual([
      "email",
      "whatsapp",
    ]);
  });
});

describe("validateParticipantePatch", () => {
  it("valida só o que está presente no payload parcial", () => {
    expect(validateParticipantePatch({ sector: "Logística" })).toEqual([]);
    expect(validateParticipantePatch({ phone: "11999" }).map((error) => error.field)).toEqual(["phone"]);
    // Lista vazia é o canal de quem ficou sem contato, não erro de preenchimento.
    expect(validateParticipantePatch({ channels: [] })).toEqual([]);
    expect(validateParticipantePatch({ channels: ["telegram"] as never }).map((e) => e.field)).toEqual(["channels"]);
    expect(validateParticipantePatch({ document: "  " }).map((error) => error.field)).toEqual(["document"]);
  });

  // null em contato é "apague", não valor inválido. Sem esta distinção a
  // revalidação do servidor reprovaria o próprio caminho de apagar.
  it("aceita null em email e phone", () => {
    expect(validateParticipantePatch({ email: null })).toEqual([]);
    expect(validateParticipantePatch({ phone: null })).toEqual([]);
    expect(validateParticipantePatch({ email: null, phone: null })).toEqual([]);
  });
});

describe("parseParticipanteApiError", () => {
  it("mapeia o envelope de validação campo a campo preferindo ctx.error", () => {
    const parsed = parseParticipanteApiError(422, {
      detail: [
        {
          type: "value_error",
          loc: ["body", "phone"],
          msg: "Value error, phone deve estar no formato E.164, ex.: +5511999999999.",
          ctx: { error: "phone deve estar no formato E.164, ex.: +5511999999999." },
        },
        {
          type: "string_too_short",
          loc: ["body", "name"],
          msg: "String should have at least 1 character",
          ctx: { min_length: 1 },
        },
      ],
      mensagem: "Erro de validação do payload. Verifique o formato dos dados enviados.",
      body_recebido: '{"name": ""}',
    });

    expect(parsed.fieldErrors).toEqual([
      { field: "phone", message: "phone deve estar no formato E.164, ex.: +5511999999999." },
      { field: "name", message: "String should have at least 1 character" },
    ]);
    expect(parsed.message).toBe("Erro de validação do payload. Verifique o formato dos dados enviados.");
  });

  it("trata 422 com detail string (canal obrigatório / document obrigatório)", () => {
    const parsed = parseParticipanteApiError(422, { detail: "document é obrigatório em campanha por CPF." });
    expect(parsed.fieldErrors).toEqual([]);
    expect(parsed.message).toBe("document é obrigatório em campanha por CPF.");
  });

  it("troca a recusa de documento por uma frase genérica no campo", () => {
    const parsed = parseParticipanteApiError(422, {
      detail:
        "document CPF com 9 dígito(s) — o CPF tem 11 e os zeros à esquerda fazem parte dele; formate a coluna como Texto na planilha",
    });

    expect(parsed.fieldErrors).toEqual([
      { field: "document", message: "Formato de documento inválido — confira o CPF ou passaporte." },
    ]);
    expect(parsed.message).toBe("Verifique os campos destacados.");
    expect(parsed.message).not.toContain("document");
  });

  it("vale para qualquer contagem de dígitos e também no envelope campo a campo", () => {
    expect(parseParticipanteApiError(422, { detail: "CPF com 12 dígito(s)" }).fieldErrors[0]!.message).toBe(
      "Formato de documento inválido — confira o CPF ou passaporte.",
    );

    const parsed = parseParticipanteApiError(422, {
      detail: [
        {
          type: "value_error",
          loc: ["body", "document"],
          msg: "Value error, CPF com 8 dígito(s) — formate a coluna como Texto na planilha",
          ctx: { error: "CPF com 8 dígito(s) — formate a coluna como Texto na planilha" },
        },
      ],
    });
    expect(parsed.fieldErrors[0]).toEqual({
      field: "document",
      message: "Formato de documento inválido — confira o CPF ou passaporte.",
    });
  });

  it("repassa o detail de 409 (regra de negócio) e usa fallback quando não há corpo", () => {
    expect(parseParticipanteApiError(409, { detail: "Participante já respondeu." }).message).toBe(
      "Participante já respondeu.",
    );
    expect(parseParticipanteApiError(404, {}).message).toBe(
      "Cadastro de participantes indisponível para esta pesquisa.",
    );
  });

  it("reescreve a recusa por status da avaliação (cita id do card e enum interno)", () => {
    const parsed = parseParticipanteApiError(409, {
      detail: "Avaliação 1323997823 não está em_andamento — não é possível atualizar participante.",
    });
    expect(parsed.message).toBe(
      "Esta pesquisa já seguiu para a próxima fase — não é mais possível incluir ou editar participantes.",
    );
    expect(parsed.message).not.toContain("1323997823");
    expect(parsed.message).not.toContain("em_andamento");
  });

  it("nomeia a fase quando a API informa o status atual", () => {
    expect(
      parseParticipanteApiError(409, {
        detail: "Avaliação 1323997823 não está em_andamento (status atual: arquivado).",
      }).message,
    ).toBe("Esta pesquisa já está arquivada — não é mais possível incluir ou editar participantes.");
    expect(
      parseParticipanteApiError(409, {
        detail: "Avaliação 1323997823 não está em_andamento (status atual: em_avaliacao).",
      }).message,
    ).toBe("Esta pesquisa já está em avaliação — não é mais possível incluir ou editar participantes.");
  });

  it("não repassa o detail técnico de 404 (cita `avaliacoes`, lote e endpoint)", () => {
    const parsed = parseParticipanteApiError(404, {
      detail:
        "Avaliação 1427337170 não encontrada em `avaliacoes` — importe ao menos um participante em lote antes de usar este endpoint.",
    });
    expect(parsed.message).not.toContain("avaliacoes");
    expect(parsed.message).not.toContain("endpoint");
    expect(parsed.message).toBe("Cadastro de participantes indisponível para esta pesquisa.");
  });
});

describe("regras de bloqueio", () => {
  it("bloqueia edição de quem respondeu ou foi excluído", () => {
    expect(motivoBloqueioEdicao(listItem({ responded: true }))).toContain("respondeu");
    expect(motivoBloqueioEdicao(listItem({ active: false }))).toContain("excluído");
    expect(motivoBloqueioEdicao(listItem())).toBeNull();
  });

  it("bloqueia exclusão de quem respondeu ou já foi excluído", () => {
    expect(motivoBloqueioExclusao(listItem({ responded: true }))).toContain("respondeu");
    expect(motivoBloqueioExclusao(listItem({ active: false }))).toContain("excluído");
    expect(motivoBloqueioExclusao(listItem())).toBeNull();
  });

  it("bloqueia envio sem canal, para quem respondeu e para quem foi excluído", () => {
    expect(motivoBloqueioEnvio(listItem({ responded: true }))).toContain("respondeu");
    expect(motivoBloqueioEnvio(listItem({ active: false }))).toContain("excluído");
    // Sem preview de contato não há para onde mandar.
    expect(
      motivoBloqueioEnvio(listItem({ email_preview: null, phone_preview: null })),
    ).toContain("Sem e-mail e sem celular");
    expect(motivoBloqueioEnvio(listItem())).toBeNull();
  });

  it("oferece só os canais com contato cadastrado", () => {
    expect(canaisDisponiveis(listItem())).toEqual(["email", "whatsapp"]);
    expect(canaisDisponiveis(listItem({ phone_preview: null }))).toEqual(["email"]);
    expect(canaisDisponiveis(listItem({ email_preview: "  " }))).toEqual(["whatsapp"]);
  });
});

describe("inferModalidade", () => {
  it("infere pelo identifier_type de quem já está cadastrado", () => {
    expect(inferModalidade([])).toBe("desconhecida");
    expect(inferModalidade([listItem({ identifier_type: "dt" })])).toBe("dt");
    expect(inferModalidade([listItem({ identifier_type: "dt" }), listItem({ identifier_type: "cpf" })])).toBe("cpf");
    expect(inferModalidade([listItem({ identifier_type: "passaporte" })])).toBe("cpf");
  });
});

describe("contagem de envios", () => {
  // Sem status por canal o contador é o que há: degrada para o comportamento
  // antigo em vez de esvaziar o subfiltro.
  it("distingue recebido, não recebido e indefinido pelo contador", () => {
    expect(contagemEnvios(listItem({ invites_sent: 2 }))).toBe(2);
    expect(recebeuConvite(listItem({ invites_sent: 1 }))).toBe(true);
    expect(recebeuConvite(listItem({ invites_sent: 0 }))).toBe(false);
    expect(recebeuConvite(listItem())).toBeNull();
    expect(recebeuConvite(listItem({ invites_sent: null }))).toBeNull();
  });

  it("só considera o envio conhecido quando alguém tem a informação", () => {
    expect(envioConhecido([listItem(), listItem()])).toBe(false);
    expect(envioConhecido([listItem(), listItem({ invites_sent: 0 })])).toBe(true);
  });
});

describe("recebeuConvite pelo status por canal", () => {
  // A regressão que motivou a mudança: `invites_sent` conta a ordem que produziu
  // mensagem, inclusive a que voltou com endereço inexistente. Quem levou bounce
  // aparecia em "Receberam" e saía de "Não receberam" — o recorte que o painel
  // abre por padrão.
  it("não conta como recebido quem levou falha permanente", () => {
    const item = listItem({
      invites_sent: 1,
      last_notification: [
        { channel: "email", status: "PERMANENT_FAILURE", failure_code: "invalid_address", retriable: false },
      ],
    });
    expect(contagemEnvios(item)).toBe(1);
    expect(recebeuConvite(item)).toBe(false);
  });

  it("aceita SENT como recebido — no e-mail é o teto observável", () => {
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "SENT" }] })),
    ).toBe(true);
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "whatsapp", status: "DELIVERED" }] })),
    ).toBe(true);
  });

  it("basta um canal ter chegado", () => {
    expect(
      recebeuConvite(
        listItem({
          invites_sent: 1,
          last_notification: [
            { channel: "email", status: "PERMANENT_FAILURE", failure_code: "invalid_address" },
            { channel: "whatsapp", status: "DELIVERED" },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("lista vazia é 'nunca notificada', não ausência de dado", () => {
    expect(recebeuConvite(listItem({ last_notification: [] }))).toBe(false);
  });

  it("só coisa em curso ainda não é resposta", () => {
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "PENDING" }] })),
    ).toBeNull();
  });

  it("não quebra em status desconhecido — string aberta", () => {
    expect(
      recebeuConvite(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "QUEUED_V2" }] })),
    ).toBe(false);
  });
});

// Responder é a única prova direta de que a mensagem chegou, e ela não depende
// de a API ter registrado o disparo. Campanha antiga, disparada antes de existir
// rastreamento de notificação, chega aqui com `invites_sent: 0` e
// `last_notification: []` — que é ausência de REGISTRO, não ausência de envio.
describe("responded manda na leitura de envio", () => {
  const semRegistro: Partial<ParticipanteListItem> = { invites_sent: 0, last_notification: [] };

  it("quem respondeu não é 'nunca enviado', mesmo sem registro nenhum", () => {
    expect(nuncaHouveEnvio(listItem({ ...semRegistro, responded: true }))).toBe(false);
    // E quem não respondeu continua caindo no que a API diz.
    expect(nuncaHouveEnvio(listItem({ ...semRegistro, responded: false }))).toBe(true);
  });

  it("quem respondeu recebeu, contra qualquer silêncio da trilha", () => {
    expect(recebeuConvite(listItem({ ...semRegistro, responded: true }))).toBe(true);
    expect(recebeuConvite(listItem({ responded: true }))).toBe(true);
    expect(recebeuConvite(listItem({ ...semRegistro, responded: false }))).toBe(false);
  });

  it("a resposta ganha até de NOT_SENT em todo canal", () => {
    const item = listItem({
      responded: true,
      invites_sent: 0,
      last_notification: [{ channel: "email", status: "NOT_SENT" }],
    });
    expect(nuncaHouveEnvio(item)).toBe(false);
    expect(recebeuConvite(item)).toBe(true);
  });

  // Se contasse quem respondeu, o subfiltro ligaria em toda pesquisa com uma
  // resposta sequer — inclusive naquelas em que a API não informa nada sobre
  // quem ainda falta, que são exatamente as pessoas que ele recorta.
  it("quem respondeu não habilita o subfiltro sozinho", () => {
    expect(envioConhecido([listItem({ responded: true }), listItem({ responded: false })])).toBe(false);
    expect(envioConhecido([listItem({ responded: true }), listItem({ invites_sent: 0 })])).toBe(true);
  });
});

// `coverage_reliable: false` = a API não tem dado suficiente sobre esta pessoa
// (avaliação de antes do rastreio de notificação, sem nenhum registro).
// Afirmar "não recebeu" nesse caso seria potencialmente falso, então o
// resultado é `null` — o mesmo "cedo para dizer" de quem só tem coisa em
// curso —, e não `false`.
describe("coverage_reliable", () => {
  it("responde null em vez de confiar no contador ou no status por canal", () => {
    expect(recebeuConvite(listItem({ coverage_reliable: false, invites_sent: 0 }))).toBeNull();
    expect(
      recebeuConvite(
        listItem({ coverage_reliable: false, last_notification: [{ channel: "email", status: "SENT" }] }),
      ),
    ).toBeNull();
    expect(recebeuConvite(listItem({ coverage_reliable: false, last_notification: [] }))).toBeNull();
  });

  // Responder é prova direta e independente do rastreio de notificação — a
  // API pode não confiar no envio e ainda assim a pessoa ter respondido.
  it("não sobrepõe responded, que continua sendo prova mais forte", () => {
    expect(recebeuConvite(listItem({ coverage_reliable: false, responded: true }))).toBe(true);
  });

  it("não entra na conta de envioConhecido, do mesmo jeito que 'em curso'", () => {
    expect(envioConhecido([listItem({ coverage_reliable: false }), listItem({ responded: true })])).toBe(false);
    expect(envioConhecido([listItem({ coverage_reliable: false }), listItem({ invites_sent: 0 })])).toBe(true);
  });

  it("some tanto de 'Receberam' quanto de 'Não receberam'", () => {
    const items = [
      listItem({ id: "confiavel", invites_sent: 1 }),
      listItem({ id: "nao-confiavel", coverage_reliable: false, invites_sent: 0 }),
    ];
    const ids = (envio: "todos" | "receberam" | "nao-receberam") =>
      filterParticipantes(items, { busca: "", filtro: "todos", envio }).map((item) => item.id);
    expect(ids("todos")).toEqual(["confiavel", "nao-confiavel"]);
    expect(ids("receberam")).toEqual(["confiavel"]);
    expect(ids("nao-receberam")).toEqual([]);
  });
});

describe("nuncaHouveEnvio", () => {
  it("é verdade quando o contador está em zero", () => {
    expect(nuncaHouveEnvio(listItem({ invites_sent: 0 }))).toBe(true);
    expect(nuncaHouveEnvio(listItem({ invites_sent: 0, last_notification: [] }))).toBe(true);
  });

  it("o contador desmente NOT_SENT no último status", () => {
    // Rodada anterior produziu mensagem (contador 1) e a última não saiu: a pessoa
    // já recebeu tentativa, então não é "nunca".
    expect(
      nuncaHouveEnvio(listItem({ invites_sent: 1, last_notification: [{ channel: "email", status: "NOT_SENT" }] })),
    ).toBe(false);
  });

  it("sem contador, cai no status por canal", () => {
    expect(nuncaHouveEnvio(listItem({ last_notification: [] }))).toBe(true);
    expect(nuncaHouveEnvio(listItem({ last_notification: [{ channel: "email", status: "NOT_SENT" }] }))).toBe(true);
    expect(
      nuncaHouveEnvio(listItem({ last_notification: [{ channel: "email", status: "PERMANENT_FAILURE" }] })),
    ).toBe(false);
    expect(nuncaHouveEnvio(listItem({ last_notification: [{ channel: "email", status: "SENT" }] }))).toBe(false);
  });

  it("não afirma nada sem dado", () => {
    expect(nuncaHouveEnvio(listItem())).toBe(false);
    expect(nuncaHouveEnvio(listItem({ invites_sent: null }))).toBe(false);
  });
});

describe("causasDeEnvio", () => {
  it("explica o canal que falhou e diz o que fazer", () => {
    const causas = causasDeEnvio(
      listItem({
        invites_sent: 1,
        last_notification: [
          {
            channel: "email",
            status: "PERMANENT_FAILURE",
            failure_code: "invalid_address",
            failure_message: "Endereço inexistente no destino",
          },
        ],
      }),
    );
    expect(causas).toHaveLength(1);
    // O texto da API vem antes do nosso rótulo: é escrito para o operador.
    expect(causas[0]).toEqual({
      canal: "email",
      rotuloCanal: "e-mail",
      causa: "Endereço inexistente no destino",
      acao: "Corrija o contato no cadastro e tente reenviar.",
    });
  });

  it("cai no rótulo do código quando a API não manda mensagem", () => {
    const [causa] = causasDeEnvio(
      listItem({ last_notification: [{ channel: "whatsapp", status: "TEMPORARY_FAILURE", failure_code: "expired" }] }),
    );
    expect(causa?.rotuloCanal).toBe("WhatsApp");
    expect(causa?.causa).toBe("a janela de resposta do WhatsApp expirou");
    expect(causa?.acao).toBe("Tente reenviar.");
  });

  it("sem código, mostra o status e não inventa conduta", () => {
    const [causa] = causasDeEnvio(listItem({ last_notification: [{ channel: "email", status: "PERMANENT_FAILURE" }] }));
    expect(causa?.causa).toBe("falha permanente, sem motivo informado");
    expect(causa?.acao).toBeNull();
  });

  it("status e canal desconhecidos aparecem crus em vez de sumir", () => {
    const [causa] = causasDeEnvio(listItem({ last_notification: [{ channel: "sms", status: "GREYLISTED" }] }));
    expect(causa?.rotuloCanal).toBe("sms");
    expect(causa?.causa).toBe("GREYLISTED");
    expect(causa?.acao).toBeNull();
  });

  it("não explica o que chegou nem o que está em curso", () => {
    expect(causasDeEnvio(listItem({ last_notification: [{ channel: "email", status: "SENT" }] }))).toEqual([]);
    expect(causasDeEnvio(listItem({ last_notification: [{ channel: "whatsapp", status: "DELIVERED" }] }))).toEqual([]);
    expect(causasDeEnvio(listItem({ last_notification: [{ channel: "email", status: "PENDING" }] }))).toEqual([]);
    expect(causasDeEnvio(listItem({ last_notification: [] }))).toEqual([]);
    expect(causasDeEnvio(listItem())).toEqual([]);
  });

  it("explica só o canal que falhou quando o outro chegou", () => {
    const causas = causasDeEnvio(
      listItem({
        last_notification: [
          { channel: "email", status: "PERMANENT_FAILURE", failure_code: "invalid_address" },
          { channel: "whatsapp", status: "DELIVERED" },
        ],
      }),
    );
    expect(causas.map((c) => c.canal)).toEqual(["email"]);
  });
});

describe("canal recusado avisa, mas não é barrado", () => {
  const optOut = (canal: "email" | "whatsapp", failure_code: string) =>
    listItem({
      invites_sent: 1,
      last_notification: [{ channel: canal, status: "REJECTED", failure_code, retriable: false }],
    });

  // A regressão que isto trava: `last_notification` descreve a mensagem que foi
  // para o contato ANTIGO. Quem corrige o WhatsApp errado e salva está trocando o
  // destinatário, e barrar pela recusa do número velho trancaria a tela justamente
  // no caso que ela existe para resolver.
  it("mantém o canal recusado disponível para envio", () => {
    const item = optOut("whatsapp", "blocked_by_recipient");
    expect(canaisDisponiveis(item)).toEqual(["email", "whatsapp"]);
    expect(motivoBloqueioEnvio(item)).toBeNull();
  });

  it("não barra nem quando os dois canais recusaram", () => {
    const item = listItem({
      invites_sent: 1,
      last_notification: [
        { channel: "email", status: "REJECTED", failure_code: "blocked_by_recipient" },
        { channel: "whatsapp", status: "REJECTED", failure_code: "blocked_by_provider" },
      ],
    });
    expect(motivoBloqueioEnvio(item)).toBeNull();
    expect(canaisComRecusa(item).map((r) => r.canal)).toEqual(["email", "whatsapp"]);
  });

  it("nomeia o motivo de cada recusa, para o aviso do modal", () => {
    expect(canaisComRecusa(optOut("email", "blocked_by_recipient"))).toEqual([
      { canal: "email", motivo: "a pessoa pediu para não receber mais por este canal" },
    ]);
    expect(canaisComRecusa(optOut("email", "blocked_by_provider"))).toEqual([
      { canal: "email", motivo: "o provedor recusou o envio" },
    ]);
    // REJECTED sem código legível ainda é recusa: o aviso não fica muto.
    expect(canaisComRecusa(optOut("whatsapp", ""))).toEqual([
      { canal: "whatsapp", motivo: "o canal está descadastrado" },
    ]);
  });

  // `retriable: false` está no payload dos três casos acima e em nenhum deles muda
  // o resultado — a decisão nunca passa por ele.
  it("falha de cadastro não gera aviso de recusa", () => {
    const item = listItem({
      invites_sent: 1,
      last_notification: [
        { channel: "email", status: "PERMANENT_FAILURE", failure_code: "invalid_address", retriable: false },
      ],
    });
    expect(canaisComRecusa(item)).toEqual([]);
    expect(motivoBloqueioEnvio(item)).toBeNull();
  });

  it("continua barrando o que não tem a ver com recusa", () => {
    expect(motivoBloqueioEnvio(listItem({ responded: true }))).toContain("respondeu");
    expect(motivoBloqueioEnvio(listItem({ active: false }))).toContain("excluído");
    expect(motivoBloqueioEnvio(listItem({ email_preview: null, phone_preview: null }))).toContain("Sem e-mail");
  });
});

describe("filterParticipantes", () => {
  const items = [
    listItem({ id: "a", name: "Maria Silva", responded: false, active: true }),
    listItem({ id: "b", name: "João Souza", responded: true, active: true, sector: "Logística" }),
    listItem({ id: "c", name: "Ana Lima", responded: false, active: false }),
  ];

  it("filtra por situação e nunca lista quem foi excluído", () => {
    // "c" está excluído (active: false) e não aparece em nenhum filtro, "Todos"
    // incluído — para o painel a pessoa saiu da campanha.
    expect(filterParticipantes(items, { busca: "", filtro: "todos" }).map((item) => item.id)).toEqual(["b", "a"]);
    expect(filterParticipantes(items, { busca: "", filtro: "respondidos" }).map((item) => item.id)).toEqual(["b"]);
    expect(filterParticipantes(items, { busca: "", filtro: "pendentes" }).map((item) => item.id)).toEqual(["a"]);
    // Nem pela busca: excluído não é alcançável.
    expect(filterParticipantes(items, { busca: "Ana", filtro: "todos" })).toHaveLength(0);
  });

  it("resume só quem a tela mostra", () => {
    expect(resumoParticipantes(items)).toEqual({ total: 2, respondidos: 1 });
  });

  it("separa quem recebeu convite de quem não recebeu, dentro do filtro", () => {
    const comEnvio = [
      listItem({ id: "recebeu", responded: false, active: true, invites_sent: 1 }),
      listItem({ id: "nao-recebeu", responded: false, active: true, invites_sent: 0 }),
      // Sem informação da API: não entra em nenhum dos dois lados — dizer "não
      // recebeu" sem dado seria inventar.
      listItem({ id: "indefinido", responded: false, active: true }),
    ];
    const ids = (envio: "todos" | "receberam" | "nao-receberam") =>
      filterParticipantes(comEnvio, { busca: "", filtro: "pendentes", envio }).map((item) => item.id);

    expect(ids("todos")).toEqual(["recebeu", "nao-recebeu", "indefinido"]);
    expect(ids("receberam")).toEqual(["recebeu"]);
    expect(ids("nao-receberam")).toEqual(["nao-recebeu"]);
  });

  it("busca ignorando acento e caixa, inclusive por setor", () => {
    expect(filterParticipantes(items, { busca: "joao", filtro: "todos" }).map((item) => item.id)).toEqual(["b"]);
    expect(filterParticipantes(items, { busca: "LOGISTICA", filtro: "todos" }).map((item) => item.id)).toEqual(["b"]);
  });

  it("ordena por nome, ignorando acento e caixa, com quem não tem nome no fim", () => {
    const desordenados = [
      listItem({ id: "sem-nome", name: "" }),
      listItem({ id: "zilda", name: "zilda alves" }),
      listItem({ id: "avila", name: "Avila Costa" }),
      listItem({ id: "acento", name: "Ávila Barros" }),
    ];
    expect(filterParticipantes(desordenados, { busca: "", filtro: "todos" }).map((item) => item.id)).toEqual([
      "acento",
      "avila",
      "zilda",
      "sem-nome",
    ]);
  });

  it("não muda a ordem do array recebido", () => {
    const originais = [...items];
    filterParticipantes(items, { busca: "", filtro: "todos" });
    expect(items).toEqual(originais);
  });
});
