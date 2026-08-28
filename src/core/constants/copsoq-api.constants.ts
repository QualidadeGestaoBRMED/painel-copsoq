// Credenciais da API COPSOQ (NR-01).
//
// Quórum, reenvio e participantes falam com a MESMA API, sob o MESMO escopo, mas
// cada repositório resolvia host e chave por conta própria, numa cadeia própria
// de nomes por serviço. Trocar o endereço ou rotacionar a chave exigia saber qual
// nome cada rota consultava primeiro, e havia fallback silencioso entre eles.
// Agora são dois nomes, um de cada coisa, usados pelos três — sem fallback: falta
// de configuração falha alto em vez de cair num host antigo.
export const COPSOQ_API_BASE_URL_ENV = "BASE_URL_API_NR_01";
export const COPSOQ_API_KEY_ENV = "API_KEY_NR_01";

export function copsoqApiBaseUrl(): string {
  // Sem barra no fim: quem consome concatena `/api/v2/...`.
  return (process.env[COPSOQ_API_BASE_URL_ENV] ?? "").trim().replace(/\/+$/, "");
}

export function copsoqApiKey(): string {
  return (process.env[COPSOQ_API_KEY_ENV] ?? "").trim();
}
