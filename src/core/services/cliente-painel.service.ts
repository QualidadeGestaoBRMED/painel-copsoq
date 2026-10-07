import { buildNr1FlowTree } from "@/src/core/services/nr1-flow.service";
import {
  isNr1JourneyTag,
  normalizeCompanyDisplayName,
  uniqueRowsByRootCard,
} from "@/src/core/services/nr1-journey.service";
import { parseDate } from "@/src/core/utils/dates";
import { normalizeText } from "@/src/core/utils/normalize";
import type {
  ClienteEtapa,
  ClienteEtapaStatus,
  ClientePainel,
  ClientePesquisa,
  ClienteQuorum,
  ClienteServico,
  ClienteUnidade,
  ClienteUnidadeStatus,
} from "@/src/types/cliente";
import type {
  DashboardRow,
  FlowDemandType,
  FlowStageStatus,
  Nr1FlowDemand,
  Nr1FlowStage,
  PesquisaSnapshotItem,
  QuorumData,
} from "@/src/types/dashboard";

// Os nomes de etapa do painel interno são os do processo (Triagem ST, Pesquisa
// NR 01...). Para o cliente, a mesma etapa ganha o nome do que acontece nela.
const ETAPA_LABELS: Record<string, string> = {
  triagem: "Planejamento técnico",
  visita: "Visita técnica",
  pesquisa: "Pesquisa com colaboradores",
  "aguardando-relatorios": "Coleta de documentos",
  laudo: "Elaboração do laudo",
  aprovacao: "Apresentação e aprovação",
  apresentacao: "Apresentação e aprovação",
  pgr: "Entrega do PGR",
};

// Etapas da pesquisa na ótica do cliente, lidas da fase do card no pipe COPSOQ:
//   coleta de respostas      → card em Em Pesquisa (ou Checklist)
//   conferência das respostas → entrou em Avaliação
//   análise dos resultados   → entrou em Laudo
//   relatório da pesquisa    → o laudo foi anexado (ainda na fase Laudo)
//   encerramento             → entrou em Finalizado
const PESQUISA_ETAPAS = [
  { id: "em-pesquisa", label: "Coleta de respostas", fase: (nome: string) => nome.includes("pesquisa") || nome.includes("checklist") },
  { id: "conferencia", label: "Conferência das respostas", fase: (nome: string) => nome.includes("avali") },
  { id: "analise", label: "Análise dos resultados", fase: (nome: string) => nome.includes("laudo") },
  { id: "relatorio", label: "Relatório da pesquisa", fase: null },
  { id: "finalizado", label: "Encerramento", fase: (nome: string) => nome.includes("final") },
] as const;

const SERVICO_LABELS: Partial<Record<FlowDemandType, { label: string; sigla: string }>> = {
  AEP: { label: "Avaliação Ergonômica Preliminar", sigla: "AEP" },
  AET: { label: "Análise Ergonômica do Trabalho", sigla: "AET" },
  PGR: { label: "Programa de Gerenciamento de Riscos", sigla: "PGR" },
  "MAPEAMENTO PSIC.": { label: "Mapeamento Psicossocial", sigla: "MAP" },
  OUTROS: { label: "Escopo em definição", sigla: "NR-01" },
};

const STATUS_MAP: Record<FlowStageStatus, ClienteEtapaStatus> = {
  done: "concluida",
  current: "atual",
  pending: "pendente",
};

function toIso(value: string | null | undefined) {
  const parsed = parseDate(value ?? null);
  return parsed ? parsed.toISOString() : null;
}

// Unidades chegam como "BARU ANDES (BARU)": dentro do próprio grupo o sufixo só repete o nome dele.
function nomeUnidade(empresa: string, grupo: string) {
  const nome = normalizeCompanyDisplayName(empresa);
  const match = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(nome);
  if (!match) return nome;
  const sufixo = normalizeText(match[2]);
  const grupoKey = normalizeText(grupo);
  return sufixo && (grupoKey.includes(sufixo) || sufixo.includes(grupoKey)) ? match[1].trim() : nome;
}

// Respostas a mais num GHE não compensam a falta em outro: cada GHE conta no máximo a própria meta.
// Mesma regra do QuorumLivePanel interno, aplicada ao snapshot por setor colapsado em GHE.
function quorumFromSnapshot(data: QuorumData): ClienteQuorum {
  const ghes = Object.entries(data.respostas_por_ghe ?? {}).map(([nome, grupo]) => {
    const agg = (grupo.setores ?? []).reduce(
      (acc, setor) => ({
        respostas: acc.respostas + setor.respostas,
        meta: acc.meta + setor.minimo_requerido,
        colaboradores: acc.colaboradores + setor.total_colaboradores,
      }),
      { respostas: 0, meta: 0, colaboradores: 0 },
    );
    const setores = Array.from(new Set((grupo.setores ?? []).map((setor) => setor.setor.trim()).filter(Boolean)));
    return { nome, setores, ...agg, atingido: agg.respostas >= agg.meta };
  });

  const necessarias = ghes.reduce((acc, ghe) => acc + ghe.meta, 0);
  const consideradas = ghes.reduce((acc, ghe) => acc + Math.min(ghe.respostas, ghe.meta), 0);
  const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

  return {
    atingido: ghes.length > 0 && ghes.every((ghe) => ghe.atingido),
    percentual: necessarias > 0 ? Math.round((consideradas / necessarias) * 100) : 0,
    respostasConsideradas: consideradas,
    respostasNecessarias: necessarias,
    totalRespostas: data.total_respostas,
    totalColaboradores: data.total_vidas,
    ghes: ghes.sort((a, b) => collator.compare(a.nome, b.nome)),
  };
}

// Quórum sem GHE nem meta (convites ainda não carregados) não diz nada ao cliente: vira "aguardando respostas".
function quorumUtil(quorum: ClienteQuorum) {
  return quorum.respostasNecessarias > 0 ? quorum : null;
}

function toEtapa(stage: Nr1FlowStage, label: string): ClienteEtapa {
  const status = STATUS_MAP[stage.status];
  return {
    id: stage.id,
    label,
    status,
    // Etapa ainda não alcançada não tem data, mesmo que o histórico traga uma passagem antiga.
    inicio: status === "pendente" ? null : (stage.startedAt ?? null),
    fim: status === "concluida" ? (stage.endedAt ?? null) : null,
  };
}

// Índice da etapa em que a pesquisa está; igual ao total quando já finalizou, -1 sem fase reconhecida.
function posicaoDaPesquisa(item: PesquisaSnapshotItem) {
  const fase = normalizeText(item.faseAtual);
  if (fase.includes("final")) return PESQUISA_ETAPAS.length;
  if (fase.includes("laudo")) return item.laudoAnexado ? 3 : 2;
  if (fase.includes("avali")) return 1;
  if (fase.includes("pesquisa") || fase.includes("checklist")) return 0;
  return -1;
}

// Entrada mais antiga e saída mais recente nas fases do pipe que casam com a etapa.
function janelaDaFase(item: PesquisaSnapshotItem, fase: ((nome: string) => boolean) | null) {
  const passagens = fase
    ? (item.phasesHistory ?? []).filter((passagem) => passagem.firstTimeIn && fase(normalizeText(passagem.phase?.name)))
    : [];
  if (passagens.length === 0) return { inicio: null, fim: null };
  const inicio = passagens.map((passagem) => passagem.firstTimeIn as string).sort()[0];
  const aberta = passagens.some((passagem) => !passagem.lastTimeOut);
  const saidas = passagens.map((passagem) => passagem.lastTimeOut).filter((valor): valor is string => Boolean(valor));
  return { inicio, fim: aberta || saidas.length === 0 ? null : saidas.sort()[saidas.length - 1] };
}

function etapasDaPesquisa(item: PesquisaSnapshotItem): ClienteEtapa[] {
  const posicao = posicaoDaPesquisa(item);
  const finalizada = posicao >= PESQUISA_ETAPAS.length;
  const entradaFinal = janelaDaFase(item, PESQUISA_ETAPAS[PESQUISA_ETAPAS.length - 1].fase).inicio;

  return PESQUISA_ETAPAS.map((etapa, index): ClienteEtapa => {
    const status: ClienteEtapaStatus = finalizada || index < posicao ? "concluida" : index === posicao ? "atual" : "pendente";
    const janela = janelaDaFase(item, etapa.fase);
    // O relatório não é uma fase: começa quando o laudo é anexado (sem data no Pipefy) e
    // termina quando o card entra em Finalizado.
    const fim = etapa.id === "relatorio" ? entradaFinal : janela.fim;
    return {
      id: etapa.id,
      label: etapa.label,
      status,
      inicio: status === "pendente" ? null : janela.inicio,
      fim: status === "concluida" ? fim : null,
    };
  });
}

function buildPesquisa(demand: Nr1FlowDemand, itemsById: Map<string, PesquisaSnapshotItem>): ClientePesquisa | null {
  const items = demand.copsoqCardIds
    .map((id) => itemsById.get(id))
    .filter((item): item is PesquisaSnapshotItem => Boolean(item));
  if (items.length === 0) return null;

  const item = items.find((candidate) => candidate.isEmAndamento) ?? items[0];
  const etapas = etapasDaPesquisa(item);
  const atual = etapas.find((etapa) => etapa.status === "atual");
  const concluida = etapas.every((etapa) => etapa.status === "concluida");
  const quorumItem = items.find((candidate) => candidate.quorumData) ?? null;

  return {
    id: item.id,
    tipo: item.tipo,
    status: concluida ? "concluida" : atual ? "atual" : "pendente",
    faseLabel: atual?.label ?? (concluida ? "Pesquisa finalizada" : "Aguardando início"),
    coletaAberta: atual?.id === "em-pesquisa",
    inicioColeta: etapas.find((etapa) => etapa.id === "em-pesquisa")?.inicio ?? null,
    etapas,
    quorum: quorumItem?.quorumData ? quorumUtil(quorumFromSnapshot(quorumItem.quorumData)) : null,
  };
}

function buildServico(demand: Nr1FlowDemand, itemsById: Map<string, PesquisaSnapshotItem>): ClienteServico {
  const meta = SERVICO_LABELS[demand.type] ?? { label: demand.label, sigla: demand.label };

  // Etapas consecutivas com o mesmo nome para o cliente (Aprovação/Apresentação) viram uma só.
  const etapas = demand.roadmapStages.reduce<ClienteEtapa[]>((acc, stage) => {
    const etapa = toEtapa(stage, ETAPA_LABELS[stage.id] ?? stage.label);
    const previous = acc[acc.length - 1];
    if (previous?.label === etapa.label) {
      if (etapa.status === "atual" || (etapa.status === "concluida" && previous.status === "pendente")) {
        previous.status = etapa.status;
      }
      previous.inicio = previous.inicio ?? etapa.inicio;
      previous.fim = previous.status === "concluida" ? (etapa.fim ?? previous.fim) : null;
      return acc;
    }
    acc.push(etapa);
    return acc;
  }, []);

  return {
    tipo: demand.type,
    label: meta.label,
    sigla: meta.sigla,
    status: STATUS_MAP[demand.status],
    etapas,
    pesquisa: buildPesquisa(demand, itemsById),
  };
}

function statusUnidade(servicos: ClienteServico[]): ClienteUnidadeStatus {
  if (servicos.length > 0 && servicos.every((servico) => servico.status === "concluida")) return "concluida";
  if (servicos.some((servico) => servico.status !== "pendente")) return "em_andamento";
  return "a_iniciar";
}

const STATUS_ORDER: Record<ClienteUnidadeStatus, number> = { em_andamento: 0, a_iniciar: 1, concluida: 2 };

export function listClienteGrupos(rows: DashboardRow[]) {
  const grupos = new Set<string>();
  rows.filter(isNr1JourneyTag).forEach((row) => {
    const grupo = (row.grupoEmpresa ?? "").trim();
    if (grupo) grupos.add(grupo);
  });
  return Array.from(grupos).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function buildClientePainel({
  rows,
  pesquisaItems,
  grupo,
  atualizadoEm,
}: {
  rows: DashboardRow[];
  pesquisaItems: PesquisaSnapshotItem[];
  grupo: string;
  atualizadoEm: string | null;
}): ClientePainel {
  const grupoKey = normalizeText(grupo);
  const grupoRows = rows.filter((row) => normalizeText(row.grupoEmpresa) === grupoKey);
  const grupoRowIds = new Set(grupoRows.map((row) => row.id));
  const grupoItems = pesquisaItems.filter(
    (item) => item.parentIds.some((id) => grupoRowIds.has(id)) || normalizeText(item.grupoEmpresa) === grupoKey,
  );
  const itemsById = new Map(grupoItems.map((item) => [item.id, item]));

  const unidades = uniqueRowsByRootCard(grupoRows.filter(isNr1JourneyTag)).map((row): ClienteUnidade => {
    const rootId = row.rootCardId || row.id;
    const journeyRows = grupoRows.filter((candidate) => (candidate.rootCardId || candidate.id) === rootId);
    const tree = buildNr1FlowTree({ selected: row, rows: grupoRows, pesquisaItems: grupoItems });
    const servicos = tree.demands.map((demand) => buildServico(demand, itemsById));
    const todasEtapas = servicos.flatMap((servico) => servico.etapas);
    const concluidas = todasEtapas.filter((etapa) => etapa.status === "concluida").length;
    const servicoAtual = servicos.find((servico) => servico.status === "atual");
    const etapaAtual = servicoAtual?.etapas.find((etapa) => etapa.status === "atual") ?? null;
    const proxima = servicos.flatMap((servico) => servico.etapas).find((etapa) => etapa.status === "pendente") ?? null;
    const status = statusUnidade(servicos);
    const inicios = journeyRows
      .map((candidate) => toIso(candidate.dataInicioFluxo))
      .filter((value): value is string => Boolean(value))
      .sort();

    return {
      id: rootId,
      nome: nomeUnidade(row.empresa, grupo),
      status,
      servicoContratado: servicos.length > 0 ? servicos.map((servico) => servico.sigla).join(" + ") : "Em definição",
      inicio: inicios[0] ?? null,
      etapaAtual: etapaAtual && servicoAtual ? `${etapaAtual.label} · ${servicoAtual.sigla}` : null,
      proximaEtapa: status === "concluida" ? null : (proxima?.label ?? null),
      progresso:
        status === "concluida" ? 100 : todasEtapas.length > 0 ? Math.round((concluidas / todasEtapas.length) * 100) : 0,
      servicos,
      pesquisaEmColeta: servicos.map((servico) => servico.pesquisa).find((pesquisa) => pesquisa?.coletaAberta) ?? null,
    };
  });

  const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
  unidades.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || collator.compare(a.nome, b.nome));

  return { grupo, atualizadoEm, unidades };
}
