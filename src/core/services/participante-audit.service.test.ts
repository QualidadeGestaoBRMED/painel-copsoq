import { describe, expect, it } from "vitest";

import { nomeDeUsuario, rotuloAcaoAudit } from "@/src/core/services/participante-audit.service";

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
