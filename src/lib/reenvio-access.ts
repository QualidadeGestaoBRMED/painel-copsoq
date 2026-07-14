import "server-only";

// Dois níveis de acesso: o painel aceita qualquer conta do domínio (regra no
// auth.ts); o reenvio exige estar na allowlist REENVIO_ALLOWED_EMAILS
// (e-mails separados por vírgula). Lista vazia = ninguém acessa (fail-closed).
export function canAccessReenvio(email: string | null | undefined): boolean {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  return (process.env.REENVIO_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}
