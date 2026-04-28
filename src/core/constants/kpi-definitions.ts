export type KpiDefinition = {
  key: string;
  title: string;
  shortDescription: string;
  definition: string;
  formula: string;
  dataSource: string;
  emptyState: string;
};

export const KPI_DEFINITIONS: Record<string, KpiDefinition> = {
  pesquisasAtivas: {
    key: "pesquisasAtivas",
    title: "Pesquisas ativas",
    shortDescription: "Cards COPSOQ ativos nas colunas de pesquisa.",
    definition: "Quantidade de cards no pipe COPSOQ que estão em andamento de pesquisa.",
    formula: "Cards em fases 'Em Pesquisa' ou 'Checklist' no pipe COPSOQ.",
    dataSource: "Pipe COPSOQ.",
    emptyState: "Quando a leitura do COPSOQ falhar, o indicador fica indisponível.",
  },
  cardsAguardandoVisita: {
    key: "cardsAguardandoVisita",
    title: "Cards aguardando visita externa",
    shortDescription: "Cards em agendamento/visita sem data de visita técnica.",
    definition: "Volume de cards em fase de visita sem preenchimento de visita técnica.",
    formula: "Fase atual contém 'agend'/'visita' e campo visitaTecnica vazio.",
    dataSource: "Histórico de fases + campos do card NR-01.",
    emptyState: "Sem exceções: exibe 0 quando não houver cards no critério.",
  },
  tmElaboracaoLaudo: {
    key: "tmElaboracaoLaudo",
    title: "TM Elaboração Laudo",
    shortDescription: "Tempo médio de etapas de laudo/relatório.",
    definition: "Média em dias das fases relacionadas à elaboração de laudo.",
    formula: "Média dos dias das fases cujo nome contém 'laudo' ou 'relatorio'.",
    dataSource: "phases_history do card NR-01.",
    emptyState: "Exibe '-' quando não houver base suficiente.",
  },
  tmElaboracaoAetAep: {
    key: "tmElaboracaoAetAep",
    title: "TM Elaboração AET/AEP",
    shortDescription: "Tempo médio das fases AET e AEP.",
    definition: "Média em dias das fases de elaboração AET/AEP.",
    formula: "Média dos dias das fases cujo nome contém 'aet' ou 'aep'.",
    dataSource: "phases_history do card NR-01.",
    emptyState: "Exibe '-' quando não houver base suficiente.",
  },
  tmRelatorioVisita: {
    key: "tmRelatorioVisita",
    title: "TM Elaboração Relatório Visita Externa",
    shortDescription: "Tempo médio entre fases de visita/agendamento.",
    definition: "Média em dias das fases de visita e agendamento.",
    formula: "Média dos dias das fases cujo nome contém 'visita' ou 'agend'.",
    dataSource: "phases_history do card NR-01.",
    emptyState: "Exibe '-' quando não houver base suficiente.",
  },
  cicloVidaAep: {
    key: "cicloVidaAep",
    title: "Ciclo de vida AEP -> finalização cliente",
    shortDescription: "Tempo do primeiro AEP até finalização cliente.",
    definition: "Tempo em dias do início de AEP até fase de finalização/aprovação.",
    formula: "diffDaysBetween(primeiro firstTimeIn com 'aep', primeiro com 'aprov'/'pgr'/'cliente').",
    dataSource: "phases_history do card NR-01.",
    emptyState: "Exibe '-' quando não houver marco inicial/final.",
  },
  cicloVidaAet: {
    key: "cicloVidaAet",
    title: "Ciclo de vida AET -> finalização cliente",
    shortDescription: "Tempo do primeiro AET até finalização cliente.",
    definition: "Tempo em dias do início de AET até fase de finalização/aprovação.",
    formula: "diffDaysBetween(primeiro firstTimeIn com 'aet', primeiro com 'aprov'/'pgr'/'cliente').",
    dataSource: "phases_history do card NR-01.",
    emptyState: "Exibe '-' quando não houver marco inicial/final.",
  },
  quorumPesquisa: {
    key: "quorumPesquisa",
    title: "Pesquisas com quórum atingido x pesquisas totais",
    shortDescription: "Percentual de quórum sobre o total de cards COPSOQ.",
    definition: "Percentual de cards COPSOQ (no recorte filtrado) com quórum atingido.",
    formula: "(cards COPSOQ com quorumAtingido=true / total de cards COPSOQ) * 100.",
    dataSource: "Pipe COPSOQ (todas as fases + campo de quórum).",
    emptyState: "Quando COPSOQ estiver indisponível, o indicador fica indisponível.",
  },
  iniciadosCompletos: {
    key: "iniciadosCompletos",
    title: "Iniciados x Completos",
    shortDescription: "Fluxo mensal dos últimos 6 meses.",
    definition: "Compara volume de cards iniciados e finalizados por mês.",
    formula: "Iniciados por dataInicioFluxo/dataSolicitacao e completos por dataFinalizacaoCliente.",
    dataSource: "Campos de datas e histórico do NR-01.",
    emptyState: "Meses sem movimento exibem zero.",
  },
  volumeTipoDemanda: {
    key: "volumeTipoDemanda",
    title: "Volume por Tipo de Demanda",
    shortDescription: "Distribuição de tipo de demanda no recorte atual.",
    definition: "Mostra participação de AEP, AET, RDT, Mapeamento Psic. e Outros.",
    formula: "Contagem por row.tipoDemanda no dataset filtrado.",
    dataSource: "Classificação de demanda no card NR-01.",
    emptyState: "Exibe zero para tipos sem ocorrência.",
  },
};
