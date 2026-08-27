import type { ParticipanteAuditOutcome } from "@/src/types/participante";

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

// A linha "Última modificação: editado por fulano em …" que existia no rodapé do
// formulário saiu, e com ela a função que a montava. Ela contava um evento — o
// último, e só da NOSSA trilha; o painel de Histórico conta todos, com canal,
// provedor e motivo, lendo a trilha da API. Manter as duas era repetir o topo da
// lista num rodapé, com a versão pior. Quem lê a trilha por participante hoje é
// `participante-historico.service`.
