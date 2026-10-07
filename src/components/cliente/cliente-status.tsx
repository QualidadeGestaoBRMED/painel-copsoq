import type { ClienteEtapa, ClienteEtapaStatus, ClientePesquisa, ClienteServico, ClienteUnidade } from "@/src/types/cliente";

// Mesma gramática de cor do painel interno: verde (primary) finalizado, ciano
// claro (secondary) em andamento, cinza pendente.
export const ETAPA_DOT: Record<ClienteEtapaStatus, string> = {
  concluida: "border-primary bg-primary",
  atual: "border-secondary bg-secondary",
  pendente: "border-border bg-card",
};

// Em que pé está a pesquisa da unidade. É o eixo do painel do cliente: abas,
// ordem da lista e destaque saem daqui.
export type PesquisaSituacao = "precisa_respostas" | "minimo_atingido" | "em_analise" | "concluida" | "nao_iniciada";

export const SITUACAO_META: Record<PesquisaSituacao, { label: string; ordem: number }> = {
  precisa_respostas: { label: "Recebendo respostas", ordem: 0 },
  minimo_atingido: { label: "Mínimo atingido", ordem: 1 },
  em_analise: { label: "Analisando resultados", ordem: 2 },
  concluida: { label: "Finalizada", ordem: 3 },
  nao_iniciada: { label: "Não iniciada", ordem: 4 },
};

export type PesquisaDaUnidade = {
  pesquisa: ClientePesquisa;
  servico: ClienteServico;
};

// Todas as pesquisas da unidade (AEP e AET podem ter a sua), a que está em coleta primeiro.
export function pesquisasDaUnidade(unidade: ClienteUnidade): PesquisaDaUnidade[] {
  const lista = unidade.servicos
    .filter((servico): servico is ClienteServico & { pesquisa: ClientePesquisa } => Boolean(servico.pesquisa))
    .map((servico) => ({ pesquisa: servico.pesquisa, servico }));
  const peso = (item: PesquisaDaUnidade) => (item.pesquisa.coletaAberta ? 0 : item.pesquisa.status === "atual" ? 1 : 2);
  return lista.sort((a, b) => peso(a) - peso(b));
}

export function situacaoDaPesquisa(pesquisa: ClientePesquisa | null | undefined): PesquisaSituacao {
  if (!pesquisa) return "nao_iniciada";
  if (pesquisa.status === "concluida") return "concluida";
  if (pesquisa.coletaAberta) return pesquisa.quorum?.atingido ? "minimo_atingido" : "precisa_respostas";
  if (pesquisa.status === "atual") return "em_analise";
  return "nao_iniciada";
}

// "Faltam N" só existe com a coleta aberta: depois dela não há mais o que buscar.
export function respostasFaltando(pesquisa: ClientePesquisa | null | undefined) {
  const quorum = pesquisa?.quorum;
  if (!quorum || !pesquisa?.coletaAberta) return null;
  return Math.max(0, quorum.respostasNecessarias - quorum.respostasConsideradas);
}

export function formatData(iso: string | null | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("pt-BR");
}

export function formatDataCurta(iso: string | null | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function etapaDataLabel(etapa: ClienteEtapa) {
  if (etapa.status === "concluida") {
    const fim = formatData(etapa.fim);
    return fim ? `Finalizada em ${fim}` : "Finalizada";
  }
  if (etapa.status === "atual") {
    const inicio = formatData(etapa.inicio);
    return inicio ? `Desde ${inicio}` : "Em andamento";
  }
  return "A iniciar";
}

export function diasEntre(inicio: string, fim: string | number) {
  const ms = (typeof fim === "number" ? fim : new Date(fim).getTime()) - new Date(inicio).getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
}

export const plural =(n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
