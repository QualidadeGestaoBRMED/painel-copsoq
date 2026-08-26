import { nomeDeUsuario, rotuloAcaoAudit } from "@/src/core/services/participante-audit.service";
import type { HistoricoCardEvento, ParticipanteAuditOutcome } from "@/src/types/participante";

// Apresentação do histórico de um card. Fica em `core/` pelo mesmo motivo do
// participante-audit.service: a formatação roda no client, que não pode importar
// de `data/` (server-only), e assim dá para testar sem banco.

const OUTCOMES_PARTICIPANTE: ParticipanteAuditOutcome[] = [
  "participante_criado",
  "participante_editado",
  "participante_desativado",
  "participante_convite_enviado",
  "participante_reenvio_individual",
];

// Os três outcomes de reenvio em lote, escritos por `insertReenvioAudit`. As
// tentativas frustradas ficam na trilha e aparecem no histórico: "pedi o reenvio
// e ninguém recebeu" é justamente o que alguém vem procurar aqui, e omitir a
// falha faria o histórico dizer que nada aconteceu.
const ROTULO_REENVIO: Record<string, string> = {
  solicitado: "Reenvio disparado",
  card_nao_encontrado_pipefy: "Reenvio recusado — card não encontrado no Pipefy",
  erro_api_reenvio: "Reenvio falhou na API",
};

export type HistoricoEventoView = {
  // Natureza da linha, que é o que decide o ícone e o que mais a linha mostra.
  tipo: "reenvio" | "participante" | "desconhecido";
  titulo: string;
  autor: string;
  quando: string;
  // Detalhes secundários já formatados, na ordem em que a tela os exibe.
  detalhes: string[];
  falhou: boolean;
};

function formatarData(iso: string): string | null {
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? null : data.toLocaleString("pt-BR");
}

// Um evento cujo `outcome` não é nenhum dos conhecidos ainda aparece, com o
// valor cru no título: a trilha é registro histórico e pode conter enum de uma
// versão anterior do painel. Esconder a linha faria o histórico mentir por
// omissão; mostrar o enum ao menos diz que algo foi registrado ali.
export function descreverEventoHistorico(evento: HistoricoCardEvento): HistoricoEventoView | null {
  const quando = formatarData(evento.createdAt);
  if (!quando) return null;

  const autor = nomeDeUsuario(evento.email);
  const detalhes: string[] = [];

  if (evento.outcome in ROTULO_REENVIO) {
    const falhou = evento.outcome !== "solicitado";
    if (evento.protocolo) detalhes.push(`protocolo ${evento.protocolo}`);
    // Zero destinatário é informação, não ausência de informação: o disparo saiu
    // e não havia ninguém elegível.
    if (evento.enviadosPara !== null && evento.enviadosPara !== undefined) {
      detalhes.push(evento.enviadosPara === 1 ? "1 destinatário" : `${evento.enviadosPara} destinatários`);
    }
    if (evento.cardPhase) detalhes.push(`fase "${evento.cardPhase}"`);
    return { tipo: "reenvio", titulo: ROTULO_REENVIO[evento.outcome]!, autor, quando, detalhes, falhou };
  }

  if (OUTCOMES_PARTICIPANTE.includes(evento.outcome as ParticipanteAuditOutcome)) {
    const acao = rotuloAcaoAudit(evento.outcome as ParticipanteAuditOutcome);
    // O UUID do participante entra abreviado: inteiro ele ocupa a linha e ninguém
    // o lê por extenso, mas o começo serve para casar duas linhas da mesma pessoa.
    if (evento.participanteId) detalhes.push(`participante ${evento.participanteId.slice(0, 8)}`);
    return {
      tipo: "participante",
      titulo: `Participante ${acao}`,
      autor,
      quando,
      detalhes,
      falhou: false,
    };
  }

  return { tipo: "desconhecido", titulo: evento.outcome, autor, quando, detalhes, falhou: false };
}

export function descreverHistorico(eventos: HistoricoCardEvento[]): HistoricoEventoView[] {
  return eventos
    .map((evento) => descreverEventoHistorico(evento))
    .filter((view): view is HistoricoEventoView => view !== null);
}
