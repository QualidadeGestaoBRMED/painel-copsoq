import "server-only";

import { randomInt } from "node:crypto";

import { getPool } from "@/src/data/dashboard-cache.data";
import type {
  HistoricoCardEvento,
  ParticipanteAuditOutcome,
  UltimaModificacaoParticipante,
} from "@/src/types/participante";

let schemaReady: Promise<void> | null = null;

// Trilha de auditoria do painel NR-01. Nasceu para o reenvio (quem pediu, qual
// card, em que fase, quantos receberam) e passou a registrar também as
// alterações no cadastro de participantes, que até aqui só existiam no log do
// servidor — ou seja, não davam para mostrar na tela nem para responder "quem
// mexeu nisso".
//
// A tabela segue chamando `reenvio_audit` por não valer uma migração de nome; o
// que distingue as duas naturezas de linha é o `outcome`, e as colunas que só
// fazem sentido para um dos dois lados ficam nulas no outro.
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await getPool().query(`
        create table if not exists reenvio_audit (
          id bigserial primary key,
          protocolo text unique,
          email text not null,
          card_id text not null,
          card_title text,
          card_phase text,
          outcome text not null,
          enviados_para integer,
          created_at timestamptz not null default now()
        )
      `);
      await getPool().query(`
        alter table reenvio_audit add column if not exists enviados_para integer
      `);
      await getPool().query(`
        alter table reenvio_audit add column if not exists protocolo text
      `);
      await getPool().query(`
        create unique index if not exists reenvio_audit_protocolo_key
          on reenvio_audit (protocolo)
      `);
      await getPool().query(`
        alter table reenvio_audit add column if not exists participante_id text
      `);
      // A leitura chaveia só pelo participante (UUID global), então o índice
      // precisa liderar por ele. O anterior liderava por card_id e não servia a
      // essa consulta; nada mais o usava.
      await getPool().query(`
        drop index if exists reenvio_audit_participante_idx
      `);
      await getPool().query(`
        create index if not exists reenvio_audit_participante_recente_idx
          on reenvio_audit (participante_id, created_at desc)
      `);
      // O índice liderado por card_id foi criado, largado e agora volta: o
      // histórico por card é a consulta que faltava quando ele foi derrubado.
      await getPool().query(`
        create index if not exists reenvio_audit_card_recente_idx
          on reenvio_audit (card_id, created_at desc)
      `);
    })().catch((error) => {
      // Permite nova tentativa no próximo request em vez de cachear a falha.
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

// Protocolo aleatório (não sequencial: um id incremental deixaria qualquer
// pessoa deduzir o volume de reenvios e citar protocolos alheios). Alfabeto
// sem caracteres ambíguos (0/O, 1/I/L) para ser fácil de ler e ditar.
const PROTOCOLO_ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function gerarProtocolo() {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += PROTOCOLO_ALFABETO[randomInt(PROTOCOLO_ALFABETO.length)];
  }
  return `RE-${code}`;
}

export type ReenvioAuditOutcome = "solicitado" | "card_nao_encontrado_pipefy" | "erro_api_reenvio";

type AuditRow = {
  protocolo: string | null;
  email: string;
  cardId: string;
  cardTitle?: string | null;
  cardPhase?: string | null;
  outcome: ReenvioAuditOutcome | ParticipanteAuditOutcome;
  enviadosPara?: number | null;
  participanteId?: string | null;
};

async function insertAuditRow(row: AuditRow) {
  await getPool().query(
    `insert into reenvio_audit
       (protocolo, email, card_id, card_title, card_phase, outcome, enviados_para, participante_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      row.protocolo,
      row.email,
      row.cardId,
      row.cardTitle ?? null,
      row.cardPhase ?? null,
      row.outcome,
      row.enviadosPara ?? null,
      row.participanteId ?? null,
    ],
  );
}

// Retorna o protocolo gravado — é o código exibido no recibo do reenvio,
// então quem precisar rastrear um envio depois pode citá-lo em vez de
// vasculhar a tabela por data/e-mail.
export async function insertReenvioAudit(entry: {
  email: string;
  cardId: string;
  cardTitle?: string | null;
  cardPhase?: string | null;
  outcome: ReenvioAuditOutcome;
  enviadosPara?: number | null;
}): Promise<string> {
  await ensureSchema();
  // 31^8 combinações tornam colisão improvável; o retry cobre o azar mesmo
  // assim, já que o índice único rejeitaria a duplicata.
  for (let attempt = 0; ; attempt++) {
    const protocolo = gerarProtocolo();
    try {
      await insertAuditRow({ ...entry, protocolo });
      return protocolo;
    } catch (error) {
      const uniqueViolation = (error as { code?: string }).code === "23505";
      if (!uniqueViolation || attempt >= 2) throw error;
    }
  }
}

// Registra uma alteração no cadastro de participantes.
//
// `protocolo` fica nulo de propósito: o código serve de recibo do reenvio, e
// gerar um para uma edição de cadastro sugeriria um comprovante que a tela não
// mostra. O índice unique aceita múltiplos nulos. `card_title`, `card_phase` e
// `enviados_para` também ficam nulos — os dois primeiros exigiriam uma consulta
// ao Pipefy por gravação, e são metadados do card, não da alteração.
export async function insertParticipanteAudit(entry: {
  email: string;
  cardId: string;
  participanteId: string;
  outcome: ParticipanteAuditOutcome;
}): Promise<void> {
  await ensureSchema();
  await insertAuditRow({ ...entry, protocolo: null });
}

// Última alteração feita PELO PAINEL naquele participante. Devolve null para
// quem entrou por importação em lote e nunca foi tocado aqui — a ausência é o
// caso comum enquanto a trilha é nova.
//
// Chaveia SÓ pelo participante, de propósito. O UUID é global e vem da API
// COPSOQ; o `card_id` da gravação, não: o PATCH do upstream é
// /participante/{id}, sem avaliação, então o card que registramos vem de quem
// chamou e ninguém confirma o vínculo. Filtrar por ele deixaria a resposta à
// mercê de um cardId torto — a edição apareceria pendurada no card errado e
// sumiria da tela do card certo. O card_id continua gravado, para contexto e
// para uma visão por card, mas não entra na identidade da consulta.
export async function selectUltimaModificacaoParticipante(
  participanteId: string,
): Promise<UltimaModificacaoParticipante | null> {
  await ensureSchema();
  const result = await getPool().query<{ email: string; outcome: string; created_at: Date }>(
    `select email, outcome, created_at
       from reenvio_audit
      where participante_id = $1
      order by created_at desc
      limit 1`,
    [participanteId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    email: row.email,
    outcome: row.outcome as ParticipanteAuditOutcome,
    createdAt: row.created_at.toISOString(),
  };
}

// Histórico do card: reenvios e alterações de cadastro na mesma linha do tempo,
// que é como o operador pensa ("o que aconteceu nesta pesquisa"). As duas
// naturezas de linha convivem na tabela e se distinguem pelo `outcome`; as
// colunas que só servem a uma delas vêm nulas na outra.
//
// Aqui a consulta chaveia por card, ao contrário da leitura por participante —
// e a ressalva de lá vale como aviso: o `card_id` de uma linha de participante é
// o que o chamador informou, sem ninguém confirmar o vínculo com a API. Então
// esta é uma visão do que o painel registrou naquele card, não uma prova do
// vínculo.
//
// `limit` existe para a tela não puxar anos de trilha de um card movimentado; o
// chamador recebe de volta se houve corte, para dizer isso em vez de fingir que
// aquilo é tudo.
export async function selectHistoricoDoCard(
  cardId: string,
  { limit = 100 }: { limit?: number } = {},
): Promise<{ eventos: HistoricoCardEvento[]; truncado: boolean }> {
  await ensureSchema();
  const result = await getPool().query<{
    protocolo: string | null;
    email: string;
    card_phase: string | null;
    outcome: string;
    enviados_para: number | null;
    participante_id: string | null;
    created_at: Date;
  }>(
    `select protocolo, email, card_phase, outcome, enviados_para, participante_id, created_at
       from reenvio_audit
      where card_id = $1
      order by created_at desc
      limit $2`,
    [cardId, limit + 1],
  );

  const truncado = result.rows.length > limit;
  return {
    eventos: result.rows.slice(0, limit).map((row) => ({
      protocolo: row.protocolo,
      email: row.email,
      cardPhase: row.card_phase,
      outcome: row.outcome,
      enviadosPara: row.enviados_para,
      participanteId: row.participante_id,
      createdAt: row.created_at.toISOString(),
    })),
    truncado,
  };
}
