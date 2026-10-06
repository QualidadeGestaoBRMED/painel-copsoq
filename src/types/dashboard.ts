export type Primitive = string | null;

export type CardRelation<TCard> = {
  name?: string | null;
  cards: TCard[];
};

export type CardNode = {
  id: string;
  title: string;
  updated_at?: string | null;
  pipe?: { id: string } | null;
  current_phase?: { name: string | null } | null;
  fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>;
  parent_relations?: CardRelation<{ id: string }> | Array<CardRelation<{ id: string }>> | null;
};

export type PhaseHistory = {
  phase: { name: string | null };
  firstTimeIn: string | null;
  lastTimeOut?: string | null;
  duration: number | null;
};

export type PesquisaTipo = "AEP" | "AET" | "PSICOSSOCIAL";
export type FlowDemandType = "AEP" | "AET" | "RDT" | "MAPEAMENTO PSIC." | "PGR" | "OUTROS";

export type ChildCard = {
  id: string;
  title: string;
  updated_at?: string | null;
  pipe: { id: string };
  current_phase: { name: string | null } | null;
  fields: Array<{ field: { id: string; label: string }; report_value: Primitive }>;
  parent_relations?: CardRelation<{ id: string }> | Array<CardRelation<{ id: string }>> | null;
  child_relations?: CardRelation<ChildCard> | Array<CardRelation<ChildCard>> | null;
};

export type CardDetails = {
  id: string;
  title: string;
  updated_at?: string | null;
  pipe?: { id: string } | null;
  current_phase?: { name: string | null } | null;
  fields: Array<{ field: { id: string; label?: string | null }; report_value: Primitive }>;
  phases_history: PhaseHistory[];
  parent_relations?: CardRelation<{ id: string }> | Array<CardRelation<{ id: string }>> | null;
  child_relations: CardRelation<ChildCard> | Array<CardRelation<ChildCard>> | null;
};

export type StepStatus = "concluido" | "em_andamento" | "gargalo" | "pendente";
export type StepColor = "verde" | "amarelo" | "vermelho" | "cinza";

export type StepperStage = {
  key: "kickoff" | "visita" | "pesquisa" | "laudo" | "pgr";
  label: string;
  status: StepStatus;
  semaforo: StepColor;
};

export type OperationalStatus = {
  statusSaude:
    | "Aguardando Agendamento"
    | "Gargalo de Pesquisa"
    | "Aguardando Aprovação Cliente"
    | "No Prazo";
  situacao: "SAUDAVEL" | "TRAVADO";
  stepper: StepperStage[];
  etapaAtualIndex: number | null;
};

export type Nr1Milestones = {
  visitaObrigatoria: boolean;
  visitaObrigatoriaFonte: "campo" | "fallback-aep-aet-agendamento" | "nao-aplicavel";
  visitaRealizada: boolean;
  copsoqPendente: boolean;
  emElaboracaoAetAep: boolean;
  laudoEmitido: boolean;
  pgrConcluido: boolean;
  slaAtualDias: number | null;
  slaAtualLimiteDias: number | null;
};

export type HistoryAuditItem = {
  phaseName: string;
  days: number;
  isCurrent: boolean;
  risk: "ok" | "warning" | "critical";
  note: string;
  firstTimeIn: string | null;
};

export type LeadAreas = {
  Comercial: number;
  Seguranca: number;
  Saude: number;
};

export type AuditData = {
  items: HistoryAuditItem[];
  leadTimeTotalDays: number;
  totalDaysFromStart: number;
  schedulePlanningDays: number | null;
  waitUntilVisitDays: number | null;
  areas: LeadAreas;
  hasHistoricalBottleneck: boolean;
  urgentTechnicalDelay: boolean;
};

export type DashboardRow = {
  id: string;
  empresa: string;
  grupoEmpresa: string | null;
  tier: string | null;
  squad: string | null;
  etiqueta: string | null;
  faseAtual: string | null;
  agingDias: number | null;
  entregaPrevistaAep: string | null;
  aepAtrasado: boolean;
  statusCopsoq: string | null;
  quorumAtingido: boolean | null;
  relatorioAep: string | null;
  laudoFinal: string | null;
  quadroAtivosNr1: string | null;
  dataSolicitacao: string | null;
  dataInicioFluxo: string | null;
  diaVisitaPlanejada: string | null;
  visitaTecnica: string | null;
  visitaObrigatoria: boolean;
  visitaObrigatoriaFonte: Nr1Milestones["visitaObrigatoriaFonte"];
  dataApresentacao: string | null;
  dataFinalizacaoCliente: string | null;
  rootCardId: string;
  executionCardId: string;
  relatedCopsoqCardIds: string[];
  relationSource: "pipefy-relation" | "legacy-diagnostic" | "none";
  gestorConta: string;
  responsavelElaboracao: string | null;
  ativosAdm: string | null;
  ativosOp: string | null;
  operational: OperationalStatus;
  hasHistoricalBottleneck: boolean;
  leadTimeTotalDays: number;
  esperaAteVisitaDias: number | null;
  tempoParaAgendarVisitaDias: number | null;
  tempoEntreAgendamentoEVisitaDias: number | null;
  tempoKickoffDias: number | null;
  tmElaboracaoLaudoDias: number | null;
  tmElaboracaoAetAepDias: number | null;
  tmElaboracaoRelatorioVisitaDias: number | null;
  cicloAepFinalizadoDias: number | null;
  cicloAetFinalizadoDias: number | null;
  tipoAnalise: string | null;
  tipoDemanda: Exclude<FlowDemandType, "PGR">;
  serviceDemandTypes: FlowDemandType[];
  servicePackageLabel: string;
  servicePackageSource: string;
  phasesHistory: PhaseHistory[];
  nr1Milestones: Nr1Milestones;
  debugFields: Array<{
    metric: string;
    source: string;
    fieldId?: string;
    fieldLabel?: string;
    value: string;
  }>;
};

export type QuorumSetor = {
  setor: string;
  total_colaboradores: number;
  respostas: number;
  minimo_requerido: number;
  quorum_atingido: boolean;
};

export type QuorumData = {
  card_id: number;
  quorum_atingido: boolean;
  total_vidas: number;
  total_respostas: number;
  respostas_por_ghe: Record<string, { setores: QuorumSetor[] }>;
};

// Resposta ao vivo de GET /api/v2/cards/{id}/status-quorum. A forma de
// `respostas_por_ghe` e a presença de `minimo_requerido` variam conforme o
// agrupamento (ver contrato); campos null são omitidos pela API.
export type QuorumPolitica = "padrao" | "hibrida";
export type QuorumAgrupamento = "por_ghe_setor" | "por_ghe" | "geral";

// Um GHE com os setores colapsados (agrupamento "por_ghe").
export type QuorumGheAgregado = {
  total_colaboradores: number;
  respostas: number;
  minimo_requerido: number;
  quorum_atingido: boolean;
};

export type QuorumStatus = {
  fase: string;
  avaliacao_id: number;
  quorum_atingido: boolean;
  total_vidas: number;
  total_respostas: number;
  politica_amostragem: QuorumPolitica;
  agrupamento: QuorumAgrupamento;
  minimo_requerido?: number | null; // presente só quando agrupamento = "geral"
  respostas_por_ghe?:
    | Record<string, { setores: QuorumSetor[] }> // por_ghe_setor
    | Record<string, QuorumGheAgregado>; // por_ghe
};

export type PesquisaSnapshotItem = {
  id: string;
  parentIds: string[];
  isAtiva: boolean;
  isColetaAtiva: boolean;
  isEmAndamento: boolean;
  isLaudoEmElaboracao: boolean;
  // Campo "Anexar laudo" preenchido: o relatório da pesquisa já foi entregue ao card.
  // Opcional porque snapshots antigos não o trazem.
  laudoAnexado?: boolean;
  tipo: PesquisaTipo;
  faseAtual: string | null;
  quorumAtingido: boolean | null;
  quorumData: QuorumData | null;
  empresa: string | null;
  tier: string | null;
  squad: string | null;
  grupoEmpresa: string | null;
  responsavelElaboracao: string | null;
  gestorConta: string | null;
  linkedParentId: string | null;
  tmLaudoCopsoqDias: number | null;
  tempoNaFaseAtualDias: number | null;
  phasesHistory: PhaseHistory[];
};

export type PesquisaSnapshotPayload = {
  status: "ready" | "degraded";
  tmLaudoCopsoqDias: number | null;
  items: PesquisaSnapshotItem[];
};

export type DashboardSyncState = {
  version: 1;
  cardUpdatedAtById: Record<string, string | null>;
  detailsById: Record<string, CardDetails>;
  copsoqHistoryById: Record<string, { title: string; phases_history: PhaseHistory[] }>;
};

export type FlowStageStatus = "done" | "current" | "pending";

export type Nr1FlowStage = {
  id: string;
  label: string;
  status: FlowStageStatus;
  days: number | null;
  // Primeira entrada e última saída do histórico nas fases da etapa (ISO). Fim
  // nulo enquanto alguma dessas fases segue aberta.
  startedAt?: string | null;
  endedAt?: string | null;
};

export type Nr1FlowDemand = {
  type: FlowDemandType;
  label: string;
  status: FlowStageStatus;
  planned: boolean;
  rootCardIds: string[];
  executionCardIds: string[];
  copsoqCardIds: string[];
  roadmapStages: Nr1FlowStage[];
  copsoqStages: Nr1FlowStage[];
  currentRoadmapPhase: string | null;
  currentCopsoqPhase: string | null;
  rowsCount: number;
  copsoqCount: number;
};

export type Nr1FlowTree = {
  title: string;
  group: string | null;
  leadTimeDays: number;
  servicePackageLabel: string;
  servicePackageSource: string;
  demands: Nr1FlowDemand[];
};

export type DashboardGlobalStatusItem = {
  key: string;
  label: string;
  semaforo: StepColor;
};

export type DashboardGlobalStatusView = {
  steps: DashboardGlobalStatusItem[];
  currentPhaseLabel: string | null;
  currentPhaseDays: number | null;
  // Status binário da jornada (considera filhos quando existem; pai parado em
  // agendamento enquanto filho corre não conta como atraso).
  statusJornada: "Atrasado" | "Em dia";
  statusJornadaMotivo: string;
};

export type TraceNode = {
  id: string;
  parentId?: string;
  level: 0 | 1 | 2 | 3;
  label: string;
  value: string;
  formula: string;
  status: "ok" | "warning" | "critical" | "neutral";
};

export type ConnectionStatus = "idle" | "connected" | "degraded" | "error";
