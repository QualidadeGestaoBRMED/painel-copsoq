import { describe, expect, it } from "vitest";

import {
  descreverUltimaModificacao,
  nomeDeUsuario,
  rotuloAcaoAudit,
} from "@/src/core/services/participante-audit.service";
import type { UltimaModificacaoParticipante } from "@/src/types/participante";

describe("nomeDeUsuario", () => {
  it("usa o local part do e-mail corporativo", () => {
    expect(nomeDeUsuario("breno.rios@grupobrmed.com.br")).toBe("breno.rios");
  });

  it("devolve o valor cru quando não há @ para cortar", () => {
    expect(nomeDeUsuario("cron")).toBe("cron");
  });

  it("não deixa a linha sair sem sujeito quando o e-mail falta", () => {
    expect(nomeDeUsuario(null)).toBe("usuário desconhecido");
    expect(nomeDeUsuario("   ")).toBe("usuário desconhecido");
  });
});

describe("rotuloAcaoAudit", () => {
  it("traduz os três outcomes do cadastro", () => {
    expect(rotuloAcaoAudit("participante_criado")).toBe("adicionado");
    expect(rotuloAcaoAudit("participante_editado")).toBe("editado");
    // Na API é "desativar"; para quem lê o log, é exclusão.
    expect(rotuloAcaoAudit("participante_desativado")).toBe("excluído");
    expect(rotuloAcaoAudit("participante_convite_enviado")).toBe("convite enviado");
    expect(rotuloAcaoAudit("participante_reenvio_individual")).toBe("pesquisa reenviada");
  });
});

describe("descreverUltimaModificacao", () => {
  const base: UltimaModificacaoParticipante = {
    email: "breno.rios@grupobrmed.com.br",
    outcome: "participante_editado",
    createdAt: "2026-08-18T18:04:00.000Z",
  };

  it("descreve quem fez o quê e quando", () => {
    const texto = descreverUltimaModificacao(base);
    expect(texto).toContain("editado por breno.rios em ");
  });

  it("distingue a ação de adicionar", () => {
    expect(descreverUltimaModificacao({ ...base, outcome: "participante_criado" })).toContain(
      "adicionado por breno.rios",
    );
  });

  // Ausência de trilha é o caso comum de quem entrou por importação em lote: a
  // tela precisa poder não mostrar nada em vez de afirmar algo.
  it("devolve null sem registro", () => {
    expect(descreverUltimaModificacao(null)).toBeNull();
    expect(descreverUltimaModificacao(undefined)).toBeNull();
  });

  it("devolve null com data inválida em vez de escrever 'Invalid Date'", () => {
    expect(descreverUltimaModificacao({ ...base, createdAt: "não é data" })).toBeNull();
  });
});
