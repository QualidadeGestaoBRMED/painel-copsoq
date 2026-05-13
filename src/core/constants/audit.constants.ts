// Limiares utilizados pela trilha de auditoria de fases (buildAudit).
// São independentes dos SLAs operacionais (NR1_SLA_DAYS): aqui o objetivo é
// classificar visualmente o risco de cada item do histórico no modal de detalhes.

export const AUDIT_THRESHOLDS = {
  // Triagem ST acima desse tempo conta como gargalo.
  triagemGargaloDias: 5,
  // Agendamento aceitável (alerta amarelo só acima desse limite).
  agendamentoAlertaDias: 3,
  // Histórico geral: qualquer fase passada que ultrapassar este limite vira
  // "hasHistoricalBottleneck" — útil para sinalizar lead time travado.
  bottleneckGeralDias: 10,
  // Aguardando relatório atualmente parado >= esse limite = atraso técnico.
  aguardandoRelatorioAtrasoDias: 7,
} as const;
