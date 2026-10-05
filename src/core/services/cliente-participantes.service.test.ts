import { describe, expect, it } from "vitest";

import { toClienteParticipantes } from "@/src/core/services/cliente-participantes.service";
import type { ParticipanteListItem } from "@/src/types/participante";

function item(overrides: Partial<ParticipanteListItem> = {}): ParticipanteListItem {
  return {
    id: "p-1",
    avaliacao_id: 1,
    identifier_type: "dt",
    name: "Ana",
    ghe: "01",
    sector: "Operação",
    role: "Analista",
    channels: ["email"],
    active: true,
    created_at: null,
    email_preview: "a***@x.com",
    phone_preview: null,
    document_preview: "***.123.***-**",
    responded: false,
    invites_sent: 1,
    last_notification: [{ channel: "email", status: "SENT" }],
    ...overrides,
  };
}

describe("toClienteParticipantes", () => {
  it("não expõe contato nem documento", () => {
    const [participante] = toClienteParticipantes([item()]);
    expect(Object.keys(participante).sort()).toEqual(["cargo", "convite", "ghe", "id", "nome", "respondeu", "setor"]);
  });

  it("deixa de fora quem foi desativado", () => {
    expect(toClienteParticipantes([item({ active: false })])).toEqual([]);
  });

  it("traduz a situação do convite", () => {
    const [recebido, naoEnviado, naoEntregue] = toClienteParticipantes([
      item({ id: "a", name: "A" }),
      item({ id: "b", name: "B", invites_sent: 0, last_notification: [] }),
      item({ id: "c", name: "C", last_notification: [{ channel: "email", status: "BOUNCED" }] }),
    ]);
    expect(recebido.convite).toBe("recebido");
    expect(naoEnviado.convite).toBe("nao_enviado");
    expect(naoEntregue.convite).toBe("nao_entregue");
  });

  it("quem respondeu recebeu o convite", () => {
    const [participante] = toClienteParticipantes([item({ responded: true, invites_sent: 0, last_notification: [] })]);
    expect(participante).toMatchObject({ respondeu: true, convite: "recebido" });
  });
});
