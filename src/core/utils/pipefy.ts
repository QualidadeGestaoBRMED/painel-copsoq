// URL canônica de um card no Pipefy. Definido em um único lugar para evitar
// divergência se o host mudar.
export const PIPEFY_BASE_URL = "https://app.pipefy.com/open-cards";

export function pipefyCardUrl(cardId: string) {
  return `${PIPEFY_BASE_URL}/${cardId}`;
}
