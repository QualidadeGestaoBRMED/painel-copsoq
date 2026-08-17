import "server-only";

// Dois níveis, igual ao reenvio: qualquer conta do domínio vê a listagem
// (mascarada, sem contato nem documento completo); escrever e abrir os dados
// reais de uma pessoa exige estar na allowlist.
//
// PARTICIPANTES_ALLOWED_EMAILS (e-mails separados por vírgula) manda; se não
// estiver definida, cai na allowlist do reenvio — quem já podia disparar
// convite é o mesmo perfil operacional que mexe no cadastro. As duas vazias =
// ninguém gerencia (fail-closed).
export function canManageParticipantes(email: string | null | undefined): boolean {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  const raw = process.env.PARTICIPANTES_ALLOWED_EMAILS ?? process.env.REENVIO_ALLOWED_EMAILS ?? "";
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}
