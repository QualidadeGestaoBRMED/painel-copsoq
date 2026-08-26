import type { ParticipanteAuditOutcome, UltimaModificacaoParticipante } from "@/src/types/participante";

// Apresentação da trilha de auditoria de participantes. Fica em `core/` para
// rodar igual no servidor e no client, e para ser testável sem banco — o insert
// e o select vivem em `data/` e não têm cobertura, como o resto daquela camada.

// Nome de exibição a partir do e-mail corporativo. Guardamos o e-mail (é o que
// a sessão garante e o que identifica sem ambiguidade), mas "breno.rios" lê
// melhor numa linha de rodapé que "breno.rios@grupobrmed.com.br".
export function nomeDeUsuario(email: string | null | undefined): string {
  const raw = String(email ?? "").trim();
  if (!raw) return "usuário desconhecido";
  const local = raw.split("@")[0]?.trim();
  return local || raw;
}

// O enum vem do endpoint da API ("desativar"), mas no painel a ação se chama
// excluir — e o log é lido por quem opera, não por quem escreveu a API.
const ROTULO_ACAO: Record<ParticipanteAuditOutcome, string> = {
  participante_criado: "adicionado",
  participante_editado: "editado",
  participante_desativado: "excluído",
  participante_convite_enviado: "convite enviado",
  // A API distingue os dois na própria trilha (NOTIFICATION_SEND contra
  // NOTIFICATION_RESEND_INDIVIDUAL), e o operador também: "mandei de novo" é o
  // que ele procura quando alguém diz que não recebeu.
  participante_reenvio_individual: "pesquisa reenviada",
};

export function rotuloAcaoAudit(outcome: ParticipanteAuditOutcome): string {
  return ROTULO_ACAO[outcome] ?? "alterado";
}

// Linha única exibida no formulário. Devolve null quando não há registro, que é
// o caso de quem veio por importação em lote — a tela então não mostra nada, em
// vez de afirmar "sem alterações", que soaria como informação apurada.
export function descreverUltimaModificacao(
  ultima: UltimaModificacaoParticipante | null | undefined,
): string | null {
  if (!ultima) return null;
  const quando = new Date(ultima.createdAt);
  if (Number.isNaN(quando.getTime())) return null;
  return `${rotuloAcaoAudit(ultima.outcome)} por ${nomeDeUsuario(ultima.email)} em ${quando.toLocaleString("pt-BR")}`;
}
