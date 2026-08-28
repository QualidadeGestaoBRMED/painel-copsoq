import "server-only";

// Segundo nível de acesso do painel.
//
// O primeiro nível é o login: qualquer conta do domínio entra (regra no
// auth.ts) e vê as telas em modo leitura — a listagem de participantes, por
// exemplo, chega mascarada pela própria API. O segundo nível é esta lista, que
// libera o que é operação de verdade: disparar reenvio de pesquisa, abrir os
// dados reais de uma pessoa (CPF, e-mail, telefone) e criar/editar/desativar
// participante.
//
// É uma lista só, num nome só (e-mails separados por vírgula). Antes eram duas
// variáveis, com fallback de uma na outra, o que dava a impressão de dois perfis
// distintos quando na prática sempre foi o mesmo: quem pode disparar um convite
// é quem mexe no cadastro. Não reintroduza a separação sem que exista, de fato,
// um perfil que possa uma coisa e não a outra.
//
// Lista vazia ou ausente = ninguém opera (fail-closed). Nunca o contrário.
export const ALLOWED_EMAILS_NR_01_ENV = "ALLOWED_EMAILS_NR_01";

export function isNr1Operator(email: string | null | undefined): boolean {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  return (process.env[ALLOWED_EMAILS_NR_01_ENV] ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}
