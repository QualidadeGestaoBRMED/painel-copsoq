// Visão do painel do cliente. É montada no servidor a partir do snapshot interno
// e só carrega o que o cliente pode ver: nada de gestor/responsável, IDs do
// Pipefy, SLA, dias na fase ou motivo de atraso.

export type ClienteEtapaStatus = "concluida" | "atual" | "pendente";

export type ClienteUnidadeStatus = "em_andamento" | "concluida" | "a_iniciar";

export type ClienteEtapa = {
  id: string;
  label: string;
  status: ClienteEtapaStatus;
  inicio: string | null;
  fim: string | null;
};

export type ClienteQuorumGhe = {
  nome: string;
  setores: string[];
  respostas: number;
  meta: number;
  colaboradores: number;
  atingido: boolean;
};

export type ClienteQuorum = {
  atingido: boolean;
  percentual: number;
  respostasConsideradas: number;
  respostasNecessarias: number;
  totalRespostas: number;
  totalColaboradores: number;
  ghes: ClienteQuorumGhe[];
};

export type ClientePesquisa = {
  // Avaliação na API COPSOQ (= card da pesquisa). É o que a aba de participantes consulta.
  id: string;
  tipo: string;
  status: ClienteEtapaStatus;
  faseLabel: string;
  coletaAberta: boolean;
  inicioColeta: string | null;
  etapas: ClienteEtapa[];
  quorum: ClienteQuorum | null;
};

export type ClienteServico = {
  tipo: string;
  label: string;
  sigla: string;
  status: ClienteEtapaStatus;
  etapas: ClienteEtapa[];
  pesquisa: ClientePesquisa | null;
};

export type ClienteUnidade = {
  id: string;
  nome: string;
  status: ClienteUnidadeStatus;
  servicoContratado: string;
  inicio: string | null;
  etapaAtual: string | null;
  proximaEtapa: string | null;
  progresso: number;
  servicos: ClienteServico[];
  pesquisaEmColeta: ClientePesquisa | null;
};

export type ClientePainel = {
  grupo: string;
  atualizadoEm: string | null;
  unidades: ClienteUnidade[];
};

// Convite: "recebido" quando alguma mensagem chegou; "nao_entregue" quando saiu e
// voltou (contato errado); "nao_enviado" quando nunca saiu; null quando a API não
// tem como afirmar.
export type ClienteConvite = "recebido" | "nao_entregue" | "nao_enviado" | null;

export type ClienteParticipante = {
  id: string;
  nome: string;
  ghe: string | null;
  setor: string | null;
  cargo: string | null;
  respondeu: boolean;
  convite: ClienteConvite;
};
