import { describe, expect, it } from "vitest";

import { inferCopsoqTipoDemanda, resolveDemandTypeFromExecutionCard } from "@/src/core/services/demand-classification.service";

const field = (id: string, value: string) => ({ field: { id, label: id }, report_value: value });

describe("inferCopsoqTipoDemanda", () => {
  it("prefere o objetivo da análise ao campo de confirmação AET (caso SUBSEA 7)", () => {
    const card = {
      title: "SUBSEA 7 - GENESIS (SUBSEA 7)",
      fields: [
        field("confirmar_envio_da_pesquisa_copsoq_aos_colaboradores_aet", "Sim"),
        field("objetivo_da_an_lise", "Avaliação Ergonômica Preliminar – AEP"),
        field("etiqueta_de_servi_o", '["AEP"]'),
      ],
    };
    expect(inferCopsoqTipoDemanda(card)).toBe("AEP");
    expect(resolveDemandTypeFromExecutionCard(card)).toBe("AEP");
  });

  it("usa a etiqueta de serviço quando não há objetivo", () => {
    const card = {
      title: "Empresa",
      fields: [field("confirmar_envio_da_pesquisa_copsoq_aos_colaboradores_aet", "Sim"), field("etiqueta_de_servi_o", '["AEP"]')],
    };
    expect(inferCopsoqTipoDemanda(card)).toBe("AEP");
  });

  it("reconhece AET pelo objetivo", () => {
    const card = { title: "Empresa", fields: [field("objetivo_da_an_lise", "Análise Ergonômica do Trabalho – AET")] };
    expect(inferCopsoqTipoDemanda(card)).toBe("AET");
  });

  it("objetivo AEP com etiqueta de mapeamento psicossocial vira PSICOSSOCIAL (caso FORSHIP)", () => {
    const card = {
      title: "PBUNBSOM - P67 (FORSHIP)",
      fields: [
        field("objetivo_da_an_lise", "Avaliação Ergonômica Preliminar – AEP"),
        field("somente_mapeamento_psicossocial", "Sim"),
        field("etiqueta_de_servi_o", "Mapeamento Psicossocial"),
      ],
    };
    expect(inferCopsoqTipoDemanda(card)).toBe("PSICOSSOCIAL");
  });

  it("objetivo AEP vence o tipo AET herdado do card pai (caso AMSPEC)", () => {
    const card = { title: "12021 (AMSPEC)", fields: [field("objetivo_da_an_lise", "Avaliação Ergonômica Preliminar – AEP")] };
    expect(inferCopsoqTipoDemanda(card, "AET")).toBe("AEP");
  });

  it("sem campo explícito, mantém a heurística dos campos AET", () => {
    const card = { title: "Empresa", fields: [field("qu_rum_atingido_aet", "Sim")] };
    expect(inferCopsoqTipoDemanda(card)).toBe("AET");
  });
});
