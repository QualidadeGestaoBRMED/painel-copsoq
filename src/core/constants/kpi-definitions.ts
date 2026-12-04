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
    shortDescription: "Cards de questionário em coleta ativa.",
    definition: "Quantidade de cards de questionário em etapa de coleta/resposta, usados como gate da etapa Pesquisa no Roadmap. Responsabilidade BR MED.",
    formula: "Cards em fases 'Em Pesquisa' ou 'Checklist' no pipe de questionários.",
    dataSource: "Pipe de questionários.",
    emptyState: "Quando a leitura dos questionários falhar, o indicador fica indisponível.",
  },
  laudosEmElaboracao: {
    key: "laudosEmElaboracao",
    title: "Laudos de FRPS em elaboração",
    shortDescription: "Cards de questionário na etapa técnica de avaliação ou elaboração do laudo.",
    definition:
      "Quantidade de cards de questionário que já saíram da coleta e estão em análise técnica ou elaboração do laudo, antes de Finalizado/Arquivo.",
    formula: "Cards em fases 'Avaliação' ou 'Laudo' no pipe de questionários (questionários em andamento menos Pesquisas ativas).",
    dataSource: "Pipe de questionários.",
    emptyState: "Quando a leitura dos questionários falhar, o indicador fica indisponível.",
  },
  cardsAguardandoVisita: {
    key: "cardsAguardandoVisita",
    title: "Cards aguardando visita externa",
    shortDescription: "Demandas com visita obrigatória ainda não realizada.",
    definition: "Volume de demandas que precisam de visita externa e ainda não possuem realização confirmada.",
    formula: "visitaObrigatoria=true e visitaRealizada=false. visitaRealizada=true quando há data de realização da visita ou anexo em 'anexar_relat_rio_elaborado'. Fallback: AEP/AET em Agendamento de Visita Externa contam como visita obrigatória; RDT só conta com campo explícito.",
    dataSource: "Campos de visita e anexo de relatório do Roadmap NR-01 + fase atual para fallback AEP/AET.",
    emptyState: "Sem exceções: exibe 0 quando não houver cards no critério.",
  },
  tmElaboracaoLaudo: {
    key: "tmElaboracaoLaudo",
    title: "TM Elaboração Laudo",
    shortDescription: "Tempo médio de elaboração técnica do laudo do questionário.",
    definition: "Média em dias úteis do pipe de questionários entre a entrada em Avaliação e a entrada em Finalizado.",
    formula: "diffBusinessDays(firstTimeIn fase 'Avaliação', firstTimeIn fase 'Finalizado').",
    dataSource: "phases_history dos cards de questionário do recorte.",
    emptyState: "Exibe '-' quando não houver base suficiente.",
  },
  tmElaboracaoAetAep: {
    key: "tmElaboracaoAetAep",
    title: "TM Elaboração AET/AEP",
    shortDescription: "Tempo médio de elaboração para demandas AET/AEP.",
    definition: "Média em dias úteis de demandas do tipo AEP/AET na etapa Demandas em Elaboração.",
    formula: "diffBusinessDays(entrada em Demandas em Elaboração, CQ/apresentação/demanda aprovada) filtrado por tipoDemanda AEP/AET.",
    dataSource: "Tipo de demanda + phases_history do Roadmap NR-01.",
    emptyState: "Exibe '-' quando não houver base suficiente.",
  },
  tmRelatorioVisita: {
    key: "tmRelatorioVisita",
    title: "TM visita externa",
    shortDescription: "Tempo médio até visita realizada.",
    definition: "Média em dias úteis entre triagem/agendamento e a data real da visita externa.",
    formula: "diffBusinessDays(entrada em Agendamento de Visita Externa ou Triagem, informar_data_da_realiza_o_da_visita). Anexo de relatório confirma visita realizada para contagem, mas não entra no TM quando não há data.",
    dataSource: "phases_history + campo de realização da visita + anexo de relatório para confirmação operacional.",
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
    title: "Quórum de pesquisas",
    shortDescription: "Percentual de quórum sobre o total de cards de questionário.",
    definition: "Percentual de cards de questionário (no recorte filtrado) com quórum atingido. Responsabilidade do cliente.",
    formula: "(cards de questionário com quorumAtingido=true / total de cards de questionário) * 100.",
    dataSource: "Pipe de questionários (todas as fases + campo de quórum).",
    emptyState: "Quando os questionários estiverem indisponíveis, o indicador fica indisponível.",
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
    shortDescription: "Distribuição de tipo de demanda dos iniciados nos últimos 6 meses.",
    definition: "Mostra quais serviços compõem as jornadas iniciadas na mesma janela mensal exibida no gráfico ao lado.",
    formula:
      "Agrupa por card raiz/jornada, filtra jornadas iniciadas nos últimos 6 meses por dataInicioFluxo/dataSolicitacao e soma os serviceDemandTypes identificados. Jornadas com pacote múltiplo podem somar em mais de um tipo.",
    dataSource: "Roadmap NR-01 do mesmo recorte e mesma janela do gráfico Iniciados x Completos.",
    emptyState: "Exibe zero para tipos sem ocorrência.",
  },
};
