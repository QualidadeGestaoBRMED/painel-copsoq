export const PHASE_IDS = ["315003799", "315059815", "315003819", "315351874"];
export const COPSOQ_PIPE_ID = "306675128";
export const DOC_TYPE_FIELD = "tipo_de_documento";
export const DOC_TYPE_VALUE = "ROADMAP NR 01";
export const DEFAULT_SLA_DAYS = 5;
export const DEFAULT_GESTOR_CONTA = "Suporte";

export const FIELD_IDS = {
  tier: [
    "informar_o_tier_que_pertence_o_cliente_formul_rio_inicial",
    "informar_o_tier_que_pertence_o_cliente",
  ],
  squad: ["informar_o_seu_squad"],
  prazoAep: ["prazo_de_entrega_do_relat_rio"],
  relatorioAep: ["anexar_relat_rio_elaborado"],
  etiqueta: ["etiqueta_st"],
  quadroAtivosNr1: ["quadro_de_ativos_nr1"],
  quorum: ["quorum_atingido"],
  gestorConta: ["gestor_da_conta", "gestor_conta", "gestor_do_cliente", "account_manager"],
  dataSolicitacao: ["informar_data_e_hora_de_solicita_o_do_cliente_e_mail"],
  diaVisitaPlanejada: [
    "informar_data_da_visita",
    "informar_o_dia_da_visita",
    "dia_da_visita",
    "data_da_visita",
    "data_visita_agendada",
  ],
  visitaTecnica: [
    "informar_data_da_realiza_o_da_visita",
    "data_realizacao_visita",
    "data_da_realizacao_da_visita",
  ],
  responsavelElaboracao: [
    "responsavel_pela_elaboracao",
    "respons_vel_pela_elabora_o",
    "responsavel_elaboracao",
    "responsavel_tecnico",
  ],
  pgrAprovado: ["documento_aprovado"],
  ativosAdm: ["quantidade_de_ativos_adm", "quantidade_de_ativos_administrativos"],
  ativosOp: ["quantidade_de_ativos_op", "quantidade_de_ativos_operacionais"],
  tipoAnalise: ["tipo_de_analise", "tipo_analise", "tipo_de_an_lise"],
  tipoDemanda: ["tipo_de_tipo", "tipo_de_demanda", "tipo", "tipo_de_documento_secundario"],
} as const;

export const QUERY_DISCOVERY = `
query getCardsByPhase($phaseId: ID!, $after: String) {
  phase(id: $phaseId) {
    cards(first: 50, after: $after) {
      pageInfo { hasNextPage endCursor }
      edges {
        node {
          id
          title
          fields {
            field { id label }
            report_value
          }
        }
      }
    }
  }
}
`;

export const QUERY_DETAILS = `
query getCardDetails($cardId: ID!) {
  card(id: $cardId) {
    id
    title
    fields {
      field { id label }
      report_value
    }
    phases_history {
      phase { name }
      firstTimeIn
      lastTimeOut
      duration
    }
    child_relations {
      cards {
        id
        pipe { id }
        current_phase { name }
        fields {
          field { id label }
          report_value
        }
      }
    }
  }
}
`;

export const QUERY_HEALTH = `
query healthCheck {
  me { id }
}
`;

export const QUERY_CARD_HISTORY = `
query getCardHistory($id: ID!) {
  card(id: $id) {
    title
    phases_history {
      phase { name }
      firstTimeIn
      lastTimeOut
      duration
    }
  }
}
`;

