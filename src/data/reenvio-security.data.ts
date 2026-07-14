import "server-only";

import { randomInt } from "node:crypto";

import { getPool } from "@/src/data/dashboard-cache.data";

let schemaReady: Promise<void> | null = null;

// Trilha de auditoria do reenvio: quem pediu, qual card, em que fase, e
// quantos participantes efetivamente receberam (quando a API confirma).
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

// Retorna o protocolo gravado — é o código exibido no recibo do reenvio,
// então quem precisar rastrear um envio depois pode citá-lo em vez de
// vasculhar a tabela por data/e-mail.
export async function insertReenvioAudit(entry: {
  email: string;
  cardId: string;
  cardTitle?: string | null;
  cardPhase?: string | null;
  outcome: "solicitado" | "card_nao_encontrado_pipefy" | "erro_api_reenvio";
  enviadosPara?: number | null;
}): Promise<string> {
  await ensureSchema();
  // 31^8 combinações tornam colisão improvável; o retry cobre o azar mesmo
  // assim, já que o índice único rejeitaria a duplicata.
  for (let attempt = 0; ; attempt++) {
    const protocolo = gerarProtocolo();
    try {
      await getPool().query(
        `insert into reenvio_audit (protocolo, email, card_id, card_title, card_phase, outcome, enviados_para)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          protocolo,
          entry.email,
          entry.cardId,
          entry.cardTitle ?? null,
          entry.cardPhase ?? null,
          entry.outcome,
          entry.enviadosPara ?? null,
        ],
      );
      return protocolo;
    } catch (error) {
      const uniqueViolation = (error as { code?: string }).code === "23505";
      if (!uniqueViolation || attempt >= 2) throw error;
    }
  }
}
