import { describe, expect, it } from "vitest";

import {
  alteracoesDoPayload,
  autorDoEvento,
  causaDaFalha,
  classificarEvento,
  detalhesDoPayload,
  restricaoDeCanal,
  descreverEventoParticipante,
  descreverHistoricoParticipante,
  rotuloCanalHistorico,
  situacaoDoEvento,
} from "@/src/core/services/participante-historico.service";
import type { ParticipanteHistoricoEvento } from "@/src/types/participante";

function evento(over: Partial<ParticipanteHistoricoEvento> = {}): ParticipanteHistoricoEvento {
  return {
    at: "2026-08-26T20:41:19.000Z",
    kind: "notification",
    type: "NOTIFICATION_SEND",
    scope: "participant",
    actor_id: "email:breno.rios@grupobrmed.com.br",
    ...over,
  };
}

describe("classificarEvento", () => {
  it("separa envio, reenvio individual e reenvio em lote", () => {
    expect(classificarEvento(evento({ type: "NOTIFICATION_SEND" }))).toBe("envio");
    expect(classificarEvento(evento({ type: "NOTIFICATION_RESEND_INDIVIDUAL" }))).toBe("reenvio");
    expect(classificarEvento(evento({ type: "NOTIFICATION_RESEND_BULK" }))).toBe("reenvio");
  });

  it("põe o lembrete antes do envio, embora ele também seja notificação", () => {
    expect(classificarEvento(evento({ type: "NOTIFICATION_REMINDER" }))).toBe("lembrete");
    expect(classificarEvento(evento({ type: "NOTIFICATION_NO_RESPONSE_REMINDER" }))).toBe("lembrete");
  });

  it("reconhece as ordens de cadastro", () => {
    expect(classificarEvento(evento({ kind: "order", type: "PARTICIPANT_CREATE" }))).toBe("criacao");
    expect(classificarEvento(evento({ kind: "order", type: "PARTICIPANT_UPDATE" }))).toBe("edicao");
    expect(classificarEvento(evento({ kind: "order", type: "PARTICIPANT_DEACTIVATE" }))).toBe("exclusao");
  });

  it("decide reprocessamento pelo kind, não pelo type", () => {
    expect(classificarEvento(evento({ kind: "processing", type: "EVALUATION_PROCESSING" }))).toBe("processamento");
  });

  // `EVALUATION_CREATE` é a campanha nascendo. Cair em "criacao" diria que
  // alguém foi cadastrado quando não foi ninguém.
  it("separa o nascimento da campanha do cadastro de uma pessoa", () => {
    expect(classificarEvento(evento({ kind: "assessment", type: "EVALUATION_CREATE" }))).toBe("criacaoPesquisa");
    expect(classificarEvento(evento({ kind: "order", type: "PARTICIPANT_CREATE" }))).toBe("criacao");
  });

  // O contrato avisa que valor novo pode aparecer sem versionar a API: a
  // classificação é por token justamente para o type de amanhã cair no lugar.
  it("classifica type que ainda não existe pelo token que ele contém", () => {
    expect(classificarEvento(evento({ type: "NOTIFICATION_RESEND_SCHEDULED_V2" }))).toBe("reenvio");
    expect(classificarEvento(evento({ kind: "order", type: "PARTICIPANT_UPDATE_BULK" }))).toBe("edicao");
  });

  it("não chuta quando não reconhece nada", () => {
    expect(classificarEvento(evento({ kind: "order", type: "ALGO_NOVO" }))).toBe("desconhecido");
  });
});

describe("autorDoEvento", () => {
  it("mostra a pessoa quando o X-Operator-Email chegou até a API", () => {
    expect(autorDoEvento("email:breno.rios@grupobrmed.com.br")).toEqual({
      autor: "breno.rios",
      automatico: false,
    });
  });

  it("chama de automático o que não teve requisição atrás", () => {
    expect(autorDoEvento("sistema")).toEqual({ autor: "automático", automatico: true });
    expect(autorDoEvento("")).toEqual({ autor: "automático", automatico: true });
    expect(autorDoEvento(null)).toEqual({ autor: "automático", automatico: true });
  });

  // Chave de API é integração, não pessoa — e também não é automático: houve uma
  // requisição, só não dá para saber de quem.
  it("nomeia a chave sem transformá-la em pessoa nem em sistema", () => {
    expect(autorDoEvento("api_key:master")).toEqual({ autor: "chave de API master", automatico: false });
    expect(autorDoEvento("api_key:")).toEqual({ autor: "chave de API", automatico: false });
  });
});

describe("rotuloCanalHistorico", () => {
  it("traduz os canais e devolve null quando o evento não é de notificação", () => {
    expect(rotuloCanalHistorico("email")).toBe("e-mail");
    expect(rotuloCanalHistorico("whatsapp")).toBe("WhatsApp");
    expect(rotuloCanalHistorico("qr_code")).toBe("QR Code");
    expect(rotuloCanalHistorico(null)).toBeNull();
  });

  it("mostra o canal cru em vez de esconder um que ainda não conhecemos", () => {
    expect(rotuloCanalHistorico("sms")).toBe("sms");
  });
});

describe("situacaoDoEvento", () => {
  it("usa rótulos curtos, próprios da linha do tempo", () => {
    expect(situacaoDoEvento("PERMANENT_FAILURE")).toBe("falha permanente");
    expect(situacaoDoEvento("DELIVERED")).toBe("entregue");
    expect(situacaoDoEvento("SUCCESS")).toBe("concluído");
  });

  it("é nulo em ordem, que não tem status", () => {
    expect(situacaoDoEvento(null)).toBeNull();
  });
});

describe("alteracoesDoPayload", () => {
  it("lê o par de retratos e só reporta o que mudou", () => {
    expect(
      alteracoesDoPayload({
        before: { name: "Maria Silva", email: "maria@empresa.com", sector: "Produção" },
        after: { name: "Maria Silva", email: "maria.silva@empresa.com", sector: "Produção" },
      }),
    ).toEqual([{ campo: "email", rotulo: "E-mail", de: "maria@empresa.com", para: "maria.silva@empresa.com", canais: null }]);
  });

  it("lê o container de alterações em qualquer das grafias", () => {
    expect(alteracoesDoPayload({ changes: { phone: { from: "+5511999998888", to: null } } })).toEqual([
      { campo: "phone", rotulo: "Celular", de: "+5511999998888", para: "(vazio)", canais: null },
    ]);
    expect(alteracoesDoPayload({ campos_alterados: { role: { de: "Operadora", para: "Supervisora" } } })).toEqual([
      { campo: "role", rotulo: "Função", de: "Operadora", para: "Supervisora", canais: null },
    ]);
  });

  // Metade da informação ainda é informação: dizer QUAL campo mudou já orienta.
  it("aceita a lista de nomes, sem valores", () => {
    expect(alteracoesDoPayload({ fields: ["name", "ghe"] })).toEqual([
      { campo: "name", rotulo: "Nome", de: null, para: null, canais: null },
      { campo: "ghe", rotulo: "GHE", de: null, para: null, canais: null },
    ]);
  });

  it("no payload achatado mostra só o lado novo, sem inventar o anterior", () => {
    expect(alteracoesDoPayload({ sector: "Manutenção" })).toEqual([
      { campo: "sector", rotulo: "Setor", de: null, para: "Manutenção", canais: null },
    ]);
  });

  // Sem esta trava, tudo o que a API anexar ao payload viraria "campo alterado".
  it("no payload achatado ignora chave que não é campo de cadastro", () => {
    expect(alteracoesDoPayload({ avaliacao_id: 1323997823, request_id: "abc", ghe: "01.1.B" })).toEqual([
      { campo: "ghe", rotulo: "GHE", de: null, para: "01.1.B", canais: null },
    ]);
  });

  it("formata lista e booleano em vez de despejar o JSON", () => {
    expect(alteracoesDoPayload({ changes: { channels: { from: ["email", "whatsapp"], to: [] } } })).toEqual([
      // Lista vazia é resposta ("ficou sem canal"), não ausência de resposta:
      // `canais: []` acende as etiquetas todas apagadas.
      { campo: "channels", rotulo: "Canais", de: "e-mail, WhatsApp", para: "(nenhum)", canais: [] },
    ]);
    expect(alteracoesDoPayload({ changes: { active: { from: true, to: false } } })).toEqual([
      { campo: "active", rotulo: "Situação", de: "sim", para: "não", canais: null },
    ]);
  });

  it("devolve vazio quando não há diff legível — a tela não inventa um", () => {
    expect(alteracoesDoPayload(null)).toEqual([]);
    expect(alteracoesDoPayload({})).toEqual([]);
    expect(alteracoesDoPayload({ motivo: "reprocessamento" })).toEqual([]);
  });
});

// A forma que a API manda de verdade em criação e edição: `fields` diz o que
// foi tocado, `values` traz o valor de parte deles. Nome, documento e contato
// ficam de fora — dado pessoal não é repetido na trilha.
describe("alteracoesDoPayload: fields + values", () => {
  const CRIACAO = {
    fields: ["canais_habilitados", "documento", "email", "funcao", "ghe", "nome", "setor"],
    values: {
      ghe: "1",
      setor: "Qualidade",
      funcao: "Função Teste",
      canais_habilitados: ["email"],
    },
  };

  it("casa cada campo com o valor que a API devolveu", () => {
    expect(alteracoesDoPayload(CRIACAO)).toEqual([
      { campo: "nome", rotulo: "Nome", de: null, para: null, canais: null },
      { campo: "email", rotulo: "E-mail", de: null, para: null, canais: null },
      { campo: "documento", rotulo: "CPF/Passaporte", de: null, para: null, canais: null },
      { campo: "ghe", rotulo: "GHE", de: null, para: "1", canais: null },
      { campo: "setor", rotulo: "Setor", de: null, para: "Qualidade", canais: null },
      { campo: "funcao", rotulo: "Função", de: null, para: "Função Teste", canais: null },
      // Os ids crus vão junto: é com eles que a tela acende as mesmas etiquetas
      // do formulário, em vez de escrever o canal por extenso.
      { campo: "canais_habilitados", rotulo: "Canais", de: null, para: "e-mail", canais: ["email"] },
    ]);
  });

  // A API entrega em ordem alfabética da chave crua ("canais_habilitados"
  // primeiro); a tela lê na ordem do formulário.
  it("reordena para a ordem do formulário", () => {
    expect(alteracoesDoPayload(CRIACAO).map((alteracao) => alteracao.rotulo)).toEqual([
      "Nome",
      "E-mail",
      "CPF/Passaporte",
      "GHE",
      "Setor",
      "Função",
      "Canais",
    ]);
  });

  it("traduz o canal no valor, como no resto da tela", () => {
    expect(alteracoesDoPayload({ fields: ["canais_habilitados"], values: { canais_habilitados: ["whatsapp", "email"] } })).toEqual(
      [
        {
          campo: "canais_habilitados",
          rotulo: "Canais",
          de: null,
          para: "WhatsApp, e-mail",
          canais: ["whatsapp", "email"],
        },
      ],
    );
  });

  // `nome` passou a vir em `values`; `email` continua só em `fields`.
  it("mostra o nome novo e diz do e-mail apenas que mudou", () => {
    expect(alteracoesDoPayload({ fields: ["email", "nome"], values: { nome: "Maria Silva" } })).toEqual([
      { campo: "nome", rotulo: "Nome", de: null, para: "Maria Silva", canais: null },
      { campo: "email", rotulo: "E-mail", de: null, para: null, canais: null },
    ]);
  });

  // A mudança não é retroativa: ordem gravada antes tem `values: {}` mesmo com
  // `nome` em `fields`. Nada pode assumir que `values.nome` existe.
  it("aceita a ordem antiga, com o nome em fields e nada em values", () => {
    expect(alteracoesDoPayload({ fields: ["nome"], values: {} })).toEqual([
      { campo: "nome", rotulo: "Nome", de: null, para: null, canais: null },
    ]);
  });

  // Os quatro que a API omite por regra (`CAMPOS_DE_CONTATO` do lado dela).
  // `telefone_e164` é o nome dela para o celular — sem o rótulo, a chave crua
  // apareceria na tela.
  it("dá nome aos quatro campos pessoais que vêm sempre sem valor", () => {
    expect(
      alteracoesDoPayload({
        fields: ["nome", "email", "telefone_e164", "documento"],
        values: {},
      }),
    ).toEqual([
      { campo: "nome", rotulo: "Nome", de: null, para: null, canais: null },
      { campo: "email", rotulo: "E-mail", de: null, para: null, canais: null },
      { campo: "telefone_e164", rotulo: "Celular", de: null, para: null, canais: null },
      { campo: "documento", rotulo: "CPF/Passaporte", de: null, para: null, canais: null },
    ]);
  });

  it("lê o mapa de valores mesmo sem a lista de campos ao lado", () => {
    expect(alteracoesDoPayload({ values: { setor: "Qualidade" } })).toEqual([
      { campo: "setor", rotulo: "Setor", de: null, para: "Qualidade", canais: null },
    ]);
  });

  // A API não diz se o contato foi apagado ou trocado — os dois chegam como o
  // campo em `fields`, sem valor. Quem responde é o resultado dos canais: no
  // painel o canal segue o contato, então canal que sumiu = contato apagado.
  it("reconhece o contato apagado pelo canal que sumiu junto", () => {
    const alteracoes = alteracoesDoPayload({
      fields: ["canais_habilitados", "telefone_e164"],
      values: { canais_habilitados: ["email"] },
    });
    expect(alteracoes.find((alteracao) => alteracao.campo === "telefone_e164")?.removido).toBe(true);
  });

  it("chama de apagados os dois contatos quando não sobrou canal nenhum", () => {
    const alteracoes = alteracoesDoPayload({
      fields: ["canais_habilitados", "email", "telefone_e164"],
      values: { canais_habilitados: [] },
    });
    expect(alteracoes.filter((alteracao) => alteracao.removido).map((alteracao) => alteracao.campo)).toEqual([
      "email",
      "telefone_e164",
    ]);
  });

  // Trocar o número não mexe nos canais, então `canais_habilitados` nem aparece
  // no evento — e sem a outra metade a tela não afirma que foi apagado.
  it("não chama de apagado o contato trocado por outro", () => {
    const semCanais = alteracoesDoPayload({ fields: ["telefone_e164"], values: {} });
    expect(semCanais[0]?.removido).toBeUndefined();

    const comCanal = alteracoesDoPayload({
      fields: ["canais_habilitados", "telefone_e164"],
      values: { canais_habilitados: ["email", "whatsapp"] },
    });
    expect(comCanal.find((alteracao) => alteracao.campo === "telefone_e164")?.removido).toBeUndefined();
  });

  // Documento não tem canal na API (o QR Code não é canal) e não pode ser
  // apagado — nunca entra na dedução.
  it("não deduz nada sobre o documento", () => {
    const alteracoes = alteracoesDoPayload({
      fields: ["canais_habilitados", "documento"],
      values: { canais_habilitados: [] },
    });
    expect(alteracoes.find((alteracao) => alteracao.campo === "documento")?.removido).toBeUndefined();
  });

  it("põe campo que não conhecemos no fim, com a chave crua", () => {
    expect(
      alteracoesDoPayload({ fields: ["campo_novo", "nome"], values: { campo_novo: "x" } }).map(
        (alteracao) => alteracao.rotulo,
      ),
    ).toEqual(["Nome", "campo_novo"]);
  });
});

// `failure_code`/`failure_message` são os mesmos de `last_notification`, então a
// tradução é a MESMA do formulário — mapa de código → texto só existe um.
describe("causa da falha", () => {
  it("usa o texto da API quando ele vem, e tira a conduta do código", () => {
    expect(
      causaDaFalha({
        failure_code: "invalid_address",
        failure_message: "Caixa inexistente no domínio empresa.com.br",
      }),
    ).toBe("Caixa inexistente no domínio empresa.com.br. Corrija o contato no cadastro e tente reenviar.");
  });

  // O texto da API às vezes termina com ponto, às vezes não — quem fecha a frase
  // é o template, senão sai "A janela expirou.. Tente reenviar".
  it("não duplica o ponto final do texto da API", () => {
    expect(causaDaFalha({ failure_code: "expired", failure_message: "A janela expirou." })).toBe(
      "A janela expirou. Tente reenviar.",
    );
  });

  it("cai no rótulo do código quando a API não escreveu o texto", () => {
    expect(causaDaFalha({ failure_code: "mailbox_unavailable", failure_message: null })).toBe(
      "A caixa de e-mail está indisponível. Tente novamente mais tarde.",
    );
  });

  // Falha sem código é caso previsto: o provider não deixou motivo legível.
  it("não inventa causa quando a API não classificou a falha", () => {
    expect(causaDaFalha({ failure_code: null, failure_message: null })).toBeNull();
    expect(causaDaFalha({})).toBeNull();
  });
});

describe("detalhesDoPayload", () => {
  it("lê o disparo: fluxo e tipo de link", () => {
    expect(
      detalhesDoPayload(evento({ type: "NOTIFICATION_SEND", payload: { fluxo: "aep", link_generico: false } }), "envio"),
    ).toEqual([
      { rotulo: "Fluxo", valor: "AEP" },
      { rotulo: "Link", valor: "individual" },
    ]);
  });

  // "reenvio" como fluxo não vira linha: o título do evento já disse isso.
  it("não repete no detalhe o que o título já diz", () => {
    expect(
      detalhesDoPayload(
        evento({ type: "NOTIFICATION_RESEND_BULK", payload: { fluxo: "reenvio", elegiveis: 12 } }),
        "reenvio",
      ),
    ).toEqual([{ rotulo: "Elegíveis no lote", valor: "12" }]);
  });

  // `elegiveis` conta o LOTE. No individual vale sempre 1 e diria a esta pessoa
  // um número que não é dela.
  it("esconde os elegíveis no reenvio individual", () => {
    expect(
      detalhesDoPayload(
        evento({ type: "NOTIFICATION_RESEND_INDIVIDUAL", payload: { fluxo: "reenvio", elegiveis: 1 } }),
        "reenvio",
      ),
    ).toEqual([]);
  });

  it("lê o resultado do reprocessamento", () => {
    expect(
      detalhesDoPayload(
        evento({
          kind: "processing",
          type: "EVALUATION_PROCESSING",
          status: "SUCCESS",
          payload: {
            total_respostas: 42,
            quorum_atingido: true,
            arquivos_anexados: 3,
            avisos: ["GHE 02 abaixo do mínimo"],
            erro: null,
          },
        }),
        "processamento",
      ),
    ).toEqual([
      { rotulo: "Respostas", valor: "42" },
      { rotulo: "Quórum", valor: "atingido" },
      { rotulo: "Arquivos anexados", valor: "3" },
      { rotulo: "Aviso", valor: "GHE 02 abaixo do mínimo" },
    ]);
  });

  it("em ERROR mostra o erro, que é tudo o que o payload traz", () => {
    expect(
      detalhesDoPayload(
        evento({ kind: "processing", type: "EVALUATION_PROCESSING", status: "ERROR", payload: { erro: "Tally fora do ar" } }),
        "processamento",
      ),
    ).toEqual([{ rotulo: "Erro", valor: "Tally fora do ar" }]);
  });

  it("não inventa linha para payload vazio", () => {
    expect(detalhesDoPayload(evento({ type: "PARTICIPANT_DELETE", payload: {} }), "exclusao")).toEqual([]);
  });
});

// `canal` no payload é a restrição que o operador pediu (`?channel=`), não o
// canal da mensagem. Chave ausente = foi para todos os habilitados.
describe("restricaoDeCanal", () => {
  it("diz que o canal foi escolhido quando é o mesmo da mensagem", () => {
    expect(
      restricaoDeCanal(
        evento({
          type: "NOTIFICATION_RESEND_INDIVIDUAL",
          channel: "email",
          payload: { fluxo: "reenvio", elegiveis: 1, canal: "email" },
        }),
      ),
    ).toBe("escolhido no disparo");
  });

  // A ausência é o padrão, e significa "todos os habilitados" — nunca "nenhum".
  it("é nula quando o disparo não foi restringido", () => {
    expect(
      restricaoDeCanal(
        evento({ type: "NOTIFICATION_RESEND_INDIVIDUAL", channel: "email", payload: { fluxo: "reenvio", elegiveis: 1 } }),
      ),
    ).toBeNull();
    // Ordem antiga e lote não têm a chave.
    expect(restricaoDeCanal(evento({ type: "NOTIFICATION_RESEND_BULK", payload: { elegiveis: 40 } }))).toBeNull();
    expect(restricaoDeCanal(evento({ payload: {} }))).toBeNull();
  });

  it("nomeia o canal quando ele diverge do da mensagem, para nada ser atribuído errado", () => {
    expect(restricaoDeCanal(evento({ channel: "whatsapp", payload: { canal: "email" } }))).toBe(
      "disparo restrito a e-mail",
    );
  });
});

describe("descreverEventoParticipante", () => {
  it("monta a linha de um reenvio individual que falhou", () => {
    const view = descreverEventoParticipante(
      evento({
        type: "NOTIFICATION_RESEND_INDIVIDUAL",
        channel: "email",
        status: "PERMANENT_FAILURE",
        provider: "mandrill",
        retries: 2,
        failure_code: "invalid_address",
        failure_message: "Caixa inexistente no domínio empresa.com.br",
      }),
    );

    expect(view).toMatchObject({
      tipo: "reenvio",
      titulo: "Pesquisa reenviada",
      autor: "breno.rios",
      falhou: true,
      canais: [
        {
          canalId: "email",
          falhou: true,
          causa: "Caixa inexistente no domínio empresa.com.br. Corrija o contato no cadastro e tente reenviar.",
          // Com causa traduzida o status sai da tela: seria a mesma notícia de
          // novo, em jargão.
          situacao: null,
        },
      ],
    });
  });

  // Falha sem código é caso previsto no contrato: o provider não deixou motivo
  // legível. O status fica, dizendo que o motivo não veio — nunca sucesso.
  it("diz que o motivo não veio quando a API não classifica a falha", () => {
    const view = descreverEventoParticipante(evento({ status: "PERMANENT_FAILURE", failure_code: null }));
    expect(view?.falhou).toBe(true);
    expect(view?.canais).toMatchObject([{ falhou: true, causa: null, situacao: "falha permanente, sem motivo informado" }]);
  });

  it("não põe 'sem motivo informado' em evento que deu certo", () => {
    const view = descreverEventoParticipante(evento({ status: "SENT" }));
    expect(view?.falhou).toBe(false);
    expect(view?.canais).toMatchObject([{ falhou: false, causa: null, situacao: "enviado" }]);
  });

  it("nomeia o reenvio em lote pelo que ele é", () => {
    expect(descreverEventoParticipante(evento({ type: "NOTIFICATION_RESEND_BULK" }))?.titulo).toBe(
      "Pesquisa reenviada em lote",
    );
  });

  // NOT_SENT é ausência de tentativa (canal sem contato, canal fora do disparo),
  // não recusa: pintar de vermelho acusaria problema onde não houve mensagem.
  it("não trata NOT_SENT como falha", () => {
    expect(descreverEventoParticipante(evento({ status: "NOT_SENT" }))?.falhou).toBe(false);
  });

  // O evento da campanha inteira continua na lista — é o que explica um disparo
  // que esta pessoa não pediu —, e quem diz do que se trata é o título.
  it("mostra o evento da avaliação inteira pelo que ele é", () => {
    const view = descreverEventoParticipante(
      evento({ kind: "processing", type: "EVALUATION_PROCESSING", scope: "assessment", status: "SUCCESS" }),
    );
    expect(view).toMatchObject({ tipo: "processamento", titulo: "Avaliação reprocessada" });
  });

  // O contrato é explícito: `actor_id: "sistema"` aqui é o valor certo, não dado
  // faltando — a campanha nasce no webhook, sem operador atrás. E não há mais
  // nada a exibir: todos os outros campos vêm nulos.
  it("monta a criação da campanha sem inventar o que não veio", () => {
    const view = descreverEventoParticipante(
      evento({
        kind: "assessment",
        type: "EVALUATION_CREATE",
        scope: "assessment",
        actor_id: "sistema",
        channel: null,
        status: null,
        provider: null,
        retries: null,
        payload: {},
      }),
    );
    expect(view).toMatchObject({
      tipo: "criacaoPesquisa",
      titulo: "Pesquisa criada",
      autor: "automático",
      canais: [],
      falhou: false,
      alteracoes: [],
      detalhes: [],
    });
  });

  it("mostra o enum cru quando não reconhece o type, em vez de sumir com a linha", () => {
    expect(descreverEventoParticipante(evento({ kind: "order", type: "ALGO_NOVO" }))?.titulo).toBe("ALGO_NOVO");
  });

  // Contato e documento vêm em `fields` e nunca em `values`. Na EDIÇÃO eles
  // ficam: de tudo o que havia para mexer, mexeram neles — e sem isso editar só
  // o e-mail abriria um detalhe vazio.
  it("mantém o campo sem valor na edição", () => {
    const view = descreverEventoParticipante(
      evento({ kind: "order", type: "PARTICIPANT_UPDATE", payload: { fields: ["email"], values: {} } }),
    );
    expect(view?.alteracoes).toEqual([{ campo: "email", rotulo: "E-mail", de: null, para: null, canais: null }]);
  });

  // Na CRIAÇÃO, não: todo cadastro nasce com os campos preenchidos, e
  // "E-mail: preenchido" diz o óbvio. O que informa ali são os valores.
  it("descarta o campo sem valor na criação", () => {
    const view = descreverEventoParticipante(
      evento({
        kind: "order",
        type: "PARTICIPANT_CREATE",
        payload: {
          fields: ["canais_habilitados", "documento", "email", "funcao", "ghe", "nome", "setor"],
          values: {
            nome: "Maria Silva",
            ghe: "1",
            setor: "Qualidade",
            funcao: "Função Teste",
            canais_habilitados: ["email"],
          },
        },
      }),
    );
    expect(view?.alteracoes.map((alteracao) => alteracao.rotulo)).toEqual([
      "Nome",
      "GHE",
      "Setor",
      "Função",
      "Canais",
    ]);
  });

  // `nome` passou a vir em `values`, mas a mudança não é retroativa: ordem
  // antiga tem o campo em `fields` e nada em `values`, e a leitura tem que
  // aguentar os dois no mesmo evento.
  it("convive com o campo que tem valor e o que não tem", () => {
    const view = descreverEventoParticipante(
      evento({
        kind: "order",
        type: "PARTICIPANT_UPDATE",
        payload: { fields: ["nome", "email", "setor"], values: { setor: "Qualidade" } },
      }),
    );
    expect(view?.alteracoes.map((alteracao) => [alteracao.rotulo, alteracao.para])).toEqual([
      ["Nome", null],
      ["E-mail", null],
      ["Setor", "Qualidade"],
    ]);
  });

  // Mês por extenso e sem segundos. Um `toLocaleString` único com estas opções
  // meteria "às" no meio; daí as duas chamadas em `formatarData`.
  it("escreve a data por extenso, sem segundos e sem 'às'", () => {
    // Meio-dia UTC para o dia não virar em nenhum fuso em que o teste rode.
    expect(descreverEventoParticipante(evento({ at: "2026-08-27T12:37:19.000Z" }))?.quando).toMatch(
      /^27 de agosto de 2026 \d{2}:\d{2}$/,
    );
  });

  it("derruba o evento sem data, que não teria onde ficar na linha do tempo", () => {
    expect(descreverEventoParticipante(evento({ at: "nem-data" }))).toBeNull();
  });
});

describe("descreverHistoricoParticipante", () => {
  it("inverte a ordem da API: a tela lê do mais recente para o mais antigo", () => {
    const views = descreverHistoricoParticipante([
      evento({ at: "2026-08-20T10:00:00.000Z", type: "PARTICIPANT_CREATE", kind: "order" }),
      evento({ at: "2026-08-24T10:00:00.000Z", type: "NOTIFICATION_SEND" }),
      evento({ at: "2026-08-26T20:41:19.000Z", type: "NOTIFICATION_RESEND_INDIVIDUAL" }),
    ]);
    expect(views.map((view) => view.titulo)).toEqual([
      "Pesquisa reenviada",
      "Pesquisa enviada",
      "Participante adicionado",
    ]);
  });

  // "É sempre o primeiro item quando existe, inclusive em empate de timestamp" —
  // e a tela lê ao contrário, então ele é o PÉ da lista. Como a API entrega do
  // mais antigo para o mais novo, o empate desempata pelo índice ao contrário.
  it("mantém a criação da pesquisa no pé da lista mesmo empatando no instante", () => {
    const at = "2026-08-20T09:15:03.114Z";
    const views = descreverHistoricoParticipante([
      evento({ at, kind: "assessment", type: "EVALUATION_CREATE", scope: "assessment", actor_id: "sistema" }),
      evento({ at, type: "NOTIFICATION_SEND" }),
    ]);
    expect(views.map((view) => view.titulo)).toEqual(["Pesquisa enviada", "Pesquisa criada"]);
  });

  // Campanha legada não tem a linha em `avaliacoes`, então o evento não existe.
  it("não exige que a criação da pesquisa esteja lá", () => {
    const views = descreverHistoricoParticipante([evento({ type: "NOTIFICATION_SEND" })]);
    expect(views.map((view) => view.tipo)).toEqual(["envio"]);
  });

  // O bug que motivou o agrupamento: um reenvio em lote com WhatsApp e e-mail
  // habilitados chega da API como dois eventos com o mesmo instante e o mesmo
  // `type` — só o `channel`/`status` diferem. Sem agrupar, a tela mostrava
  // "Pesquisa reenviada em lote" duas vezes, como se fossem dois reenvios.
  it("funde os canais do mesmo disparo numa linha só, em vez de duplicar a atividade", () => {
    const views = descreverHistoricoParticipante([
      evento({
        type: "NOTIFICATION_RESEND_BULK",
        channel: "email",
        status: "SENT",
        payload: { fluxo: "reenvio", elegiveis: 2 },
      }),
      evento({
        type: "NOTIFICATION_RESEND_BULK",
        channel: "whatsapp",
        status: "DELIVERED",
        payload: { fluxo: "reenvio", elegiveis: 2 },
      }),
    ]);

    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      titulo: "Pesquisa reenviada em lote",
      falhou: false,
      detalhes: [{ rotulo: "Elegíveis no lote", valor: "2" }],
      canais: [
        { canalId: "email", situacao: "enviado" },
        { canalId: "whatsapp", situacao: "entregue" },
      ],
    });
  });

  // Disparos de instantes ou tipos diferentes continuam linhas separadas — só
  // o MESMO disparo (mesmo instante, mesmo type) funde.
  it("não funde canais de disparos diferentes", () => {
    const views = descreverHistoricoParticipante([
      evento({ channel: "email", type: "NOTIFICATION_SEND" }),
      evento({ channel: "whatsapp", type: "NOTIFICATION_RESEND_INDIVIDUAL" }),
    ]);
    expect(views).toHaveLength(2);
    expect(new Set(views.map((view) => view.id)).size).toBe(2);
  });

  // O reprocessamento é da avaliação, não da pessoa — não tem o que fazer no
  // histórico de UM participante. `descreverEventoParticipante` continua
  // sabendo descrevê-lo, para quando existir uma linha do tempo da avaliação.
  it("esconde o reprocessamento da avaliação, que não é sobre esta pessoa", () => {
    const views = descreverHistoricoParticipante([
      evento({ type: "NOTIFICATION_SEND" }),
      evento({ kind: "processing", type: "EVALUATION_PROCESSING", scope: "assessment", status: "SUCCESS" }),
    ]);
    expect(views.map((view) => view.tipo)).toEqual(["envio"]);
  });
});
