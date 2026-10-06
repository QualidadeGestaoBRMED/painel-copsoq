export const ROADMAP_ARCHIVE_PHASE_ID = "315003811";
export const ROADMAP_ARCHIVE_SEED_CARD_IDS = ["1261028495"] as const;

export const PHASE_IDS = [
  "315003799", // Triagem Técnica (Segurança do Trabalho)
  "315059815", // Agendamento de Visita Externa
  "315003819", // Aguardando Relatórios
  "315003820", // Demandas Aprovadas (Segurança do Trabalho)
  "315003798", // Demandas em Elaboração (Segurança do Trabalho)
  "315003806", // Controle de Qualidade (Segurança do Trabalho)
  "315003809", // Rejeitados pelo Controle de Qualidade (Segurança do Trabalho)
  "340702428", // Aguardando Apresentação ao Cliente - NR1
  "315351874", // Aguardando Aprovação (PGR)
  ROADMAP_ARCHIVE_PHASE_ID, // ARQUIVO
];
export const ROADMAP_PIPE_IDS = ["302370343"] as const; // Solicitação de Serviços - SST
export const COPSOQ_PIPE_ID = "306675128";
export const COPSOQ_ACTIVE_PHASE_HINTS = ["em pesquisa", "checklist"] as const;
export const DOC_TYPE_FIELD = "tipo_de_documento";
export const DOC_TYPE_VALUE = "ROADMAP NR 01";
export const DEFAULT_SLA_DAYS = 5;
export const NR1_SLA_DAYS = {
  visita: 5,
  agendamentoAetForaRj: 3,
  copsoqResposta: 10,
  elaboracao: 15,
  apresentacao: 16,
  aprovacaoCliente: 5,
  pgrElaboracao: 5,
  pgrApresentacao: 1,
} as const;
export const DEFAULT_GESTOR_CONTA = "Suporte";

export const FIELD_IDS = {
  tier: [
    "informar_o_tier_que_pertence_o_cliente_formul_rio_inicial",
    "informar_o_tier_que_pertence_o_cliente",
  ],
  squad: ["informar_o_seu_squad"],
  grupoEmpresa: [
    "grupo_econ_mico_conforme_br_net",
    "grupo_economico_conforme_br_net",
    "grupo_econ_mico",
    "grupo_economico",
    "new_informar_a_empresa_br_net",
  ],
  empresaBrNet: ["new_informar_a_empresa_br_net"],
  prazoAep: ["prazo_de_entrega_do_relat_rio"],
  relatorioAep: ["anexar_relat_rio_elaborado"],
  etiqueta: ["etiqueta_st"],
  quadroAtivosNr1: ["quadro_de_ativos_nr1"],
  quorum: ["quorum_atingido", "qu_rum_atingido_checklist", "qu_rum_atingido_aet"],
  quorumData: ["quorum_data"],
  gestorConta: [
    "informar_o_respons_vel_pela_sua_conta_na_br_med_restored",
    "informar_o_respons_vel_pela_sua_conta_na_br_med",
    "gestor_da_conta",
    "gestor_conta",
    "gestor_do_cliente",
    "account_manager",
  ],
  dataSolicitacao: ["informar_data_e_hora_de_solicita_o_do_cliente_e_mail"],
  visitaObrigatoria: ["ser_realizada_visita_externa_nr1", "ser_necess_ria_visita_ao_cliente"],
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
  laudoFinal: [
    "anexar_relat_rio_elaborado",
    "laudo_copsoq_aep",
    "laudo_copsoq_aet",
    "laudo_copsoq_mapeamento_psicossocial",
    "anexar_laudo",
    "anexar_laudo_aet",
  ],
  apresentacao: [
    "data_da_apresenta_o_rdt",
    "data_da_apresenta_o_aep",
    "data_da_apresenta_o_aet",
    "data_da_apresenta_o_ajuste_de_pgr_altera_o",
  ],
  responsavelElaboracao: [
    "respons_vel_pela_elabora_o_do_documento_st",
    "respons_vel_pela_execu_o_do_servi_o_st",
    "respons_vel_pelo_controle_de_qualidade",
    "responsavel_pela_elaboracao",
    "respons_vel_pela_elabora_o",
    "responsavel_elaboracao",
    "responsavel_tecnico",
  ],
  pgrAprovado: ["documento_aprovado_st_2", "documento_aprovado"],
  // Laudo da pesquisa anexado no card COPSOQ (fase Laudo).
  laudoCopsoq: ["anexar_laudo", "anexar_laudo_aet"],
  ativosAdm: ["n_de_fun_es_administrativas", "quantidade_de_ativos_adm", "quantidade_de_ativos_administrativos"],
  ativosOp: ["n_de_fun_es_operacionais", "quantidade_de_ativos_op", "quantidade_de_ativos_operacionais"],
  tipoAnalise: ["objetivo_da_an_lise", "tipo_de_analise", "tipo_analise", "tipo_de_an_lise"],
  tipoDemanda: [
    "servi_o_solicitado_aet_aep",
    "servi_o_solicitado_rdt",
    "servi_o_solicitado_mapeamento_psicossocial_nr1",
    "servi_o_solicitado_pgr",
    "criar_cards_filhos_nr1_oficial",
    "criar_cards_filhos_nr1",
    "confirmar_cria_o_de_card_rdt",
    "confirmar_cria_o_de_card_aep",
    "confirmar_cria_o_de_card_aet",
    "confirmar_cria_o_de_card_pgr",
    "etiqueta_st",
    "etiquetas_ajuste",
    "servi_o_que_ser_executado",
    "tipo_de_tipo",
    "tipo_de_demanda",
    "tipo",
    "tipo_de_documento_secundario",
  ],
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
          updated_at
          pipe { id }
          current_phase {
            name
          }
          parent_relations {
            name
            cards { id }
          }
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
    updated_at
    pipe { id }
    current_phase { name }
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
    parent_relations {
      name
      cards { id }
    }
    child_relations {
      name
      cards {
        id
        title
        updated_at
        pipe { id }
        current_phase { name }
        parent_relations {
          name
          cards { id }
        }
        fields {
          field { id label }
          report_value
        }
        child_relations {
          name
          cards {
            id
            title
            updated_at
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

export const QUERY_PIPE_PHASES = `
query getPipePhases($pipeId: ID!) {
  pipe(id: $pipeId) {
    id
    phases {
      id
      name
    }
  }
}
`;
