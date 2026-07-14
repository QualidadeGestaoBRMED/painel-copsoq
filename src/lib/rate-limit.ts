import "server-only";

// Rate limit em memória, por chave (tipicamente o email da sessão). Suficiente para
// barrar abuso de um usuário específico em uma instância. Em ambiente serverless
// multi-instância (Vercel), cada instância tem seu próprio bucket — mitigação é parcial.
// Para limite distribuído estrito, migrar para Upstash Redis.

type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();

export type RateLimitOptions = {
  windowMs: number;
  max: number;
};

export type RateLimitResult =
  | { allowed: true; remaining: number; resetAtMs: number }
  | { allowed: false; retryAfterSeconds: number; resetAtMs: number };

export function checkRateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now - entry.windowStart >= options.windowMs) {
    buckets.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: options.max - 1, resetAtMs: now + options.windowMs };
  }
  if (entry.count >= options.max) {
    const retryAfterMs = options.windowMs - (now - entry.windowStart);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      resetAtMs: entry.windowStart + options.windowMs,
    };
  }
  entry.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, options.max - entry.count),
    resetAtMs: entry.windowStart + options.windowMs,
  };
}

// Limpa buckets velhos periodicamente para não vazar memória em workers de longa duração.
// Chamado oportunisticamente; não rodamos timer dedicado.
export function cleanupExpiredBuckets(windowMs: number) {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (now - entry.windowStart >= windowMs * 2) buckets.delete(key);
  }
}

// Trava exclusiva por chave — diferente do rate limit acima (que conta
// quantidade por janela), isto bloqueia qualquer segunda tentativa enquanto a
// trava estiver ativa, não importa quantas ainda "cabem" na janela. Usado
// para impedir 2 cliques quase simultâneos (do mesmo usuário OU de dois
// usuários autorizados diferentes) disparando o MESMO card duas vezes.
const locks = new Map<string, number>();

// Retorna true e trava por `ttlMs` se a chave estava livre; false se já
// estava travada (chamador deve recusar a ação, não tentar de novo sozinho).
export function tryAcquireLock(key: string, ttlMs: number): boolean {
  const now = Date.now();
  const lockedUntil = locks.get(key);
  if (lockedUntil && lockedUntil > now) return false;
  locks.set(key, now + ttlMs);
  return true;
}
