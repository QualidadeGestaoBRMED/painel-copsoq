// Tipos do CRUD de participantes da API COPSOQ (contrato STC-242,
// `{API_HOST}/api/v2`, tag "Participantes"). Espelham o contrato HTTP em
// snake_case — nada de renomear campo aqui, para o payload que sai do painel
// ser exatamente o que a API documenta.

export type ParticipanteCanal = "email" | "whatsapp";

// `dt` = campanha por link individual; `cpf`/`passaporte` = campanha por
// CPF (a API detecta CPF vs passaporte pela estrutura do valor).
export type ParticipanteIdentifierType = "dt" | "cpf" | "passaporte";

export type Participante = {
  id: string;
  avaliacao_id: number;
  identifier_type: ParticipanteIdentifierType;
  name: string | null;
  document: string | null;
  email: string | null;
  phone: string | null;
  // Código de agrupamento, não número: aceita "01", "1.A", "01.1.B" — ver
  // `GHE_FORMATO` em participante-form.service.ts. Guardar como número comeria o
  // zero à esquerda e não representaria a letra.
  ghe: string | null;
  sector: string | null;
  role: string | null;
  channels: ParticipanteCanal[];
  active: boolean;
  created_at: string | null;
  updated_at: string | null;
};

// A listagem nunca devolve contato/documento completo: vem mascarada e com
// `responded`. Para editar é obrigatório o GET unitário (dados reais).
export type ParticipanteListItem = Omit<Participante, "document" | "email" | "phone" | "updated_at"> & {
  email_preview: string | null;
  phone_preview: string | null;
  document_preview: string | null;
  responded: boolean;
  updated_at?: string | null;
  // Quantos convites já foram disparados para esta pessoa. O contrato ainda não
  // saiu, então o campo é opcional e a leitura passa só por `contagemEnvios` —
  // ausente = desconhecido, e a tela nem afirma "não recebeu" nem troca o botão
  // para "Reenviar" por conta própria.
  invites_sent?: number | null;
};

export type ParticipanteInput = {
  name?: string;
  // `null` é significativo no PATCH: apaga o contato. Nos outros campos não
  // existe apagar — null e ausente têm o mesmo efeito (preservar) — e string
  // vazia é 422, nunca sinônimo de limpar.
  email?: string | null;
  phone?: string | null;
  document?: string;
  ghe?: string;
  sector?: string;
  role?: string;
  channels?: ParticipanteCanal[];
};

// Envio de convite por participante. O contrato ainda não saiu: mandamos os
// canais escolhidos e só lemos de volta o contador, que é o que a tela usa.
export type ParticipanteEnvioResultado = {
  invites_sent?: number | null;
};

export type ParticipanteDesativacao = {
  id: string;
  avaliacao_id: number;
  active: boolean;
  deactivated_at: string | null;
};

// Erro de validação (422) já reduzido ao que a tela precisa: nome do campo e
// mensagem limpa (sem o prefixo "Value error, " do Pydantic).
export type ParticipanteFieldError = {
  field: string;
  message: string;
};

// Modalidade da campanha. A API **não expõe** isso em nenhuma resposta; só dá
// para inferir pelo `identifier_type` dos participantes já cadastrados —
// avaliação sem ninguém importado fica "desconhecida" e o jeito é tentar
// criar e tratar o 422 de `document` obrigatório.
export type ParticipanteModalidade = "dt" | "cpf" | "desconhecida";

// Trilha de auditoria do cadastro (persistida em `reenvio_audit`). Fica aqui, e
// não no módulo de dados, porque a formatação para a tela roda no client e não
// pode importar de `data/`, que é server-only.
// `participante_desativado` é o nome do endpoint da API e da coluna já gravada;
// para o operador isso se chama exclusão, e é o rótulo que a tela mostra.
export type ParticipanteAuditOutcome =
  | "participante_criado"
  | "participante_editado"
  | "participante_desativado"
  | "participante_convite_enviado";

// Uma linha do histórico do card: reenvio em lote e alteração de cadastro
// convivem aqui, e o `outcome` é o que diz qual das duas é. `outcome` fica como
// string crua de propósito — a trilha guarda o que foi gravado no dia, inclusive
// enums que já saíram de circulação, e um union fecharia a porta para a linha
// antiga aparecer na tela.
export type HistoricoCardEvento = {
  protocolo: string | null;
  email: string;
  cardPhase: string | null;
  outcome: string;
  // Só em reenvio em lote: quantas pessoas receberam naquele disparo.
  enviadosPara: number | null;
  // Só em ação de cadastro: qual participante foi tocado.
  participanteId: string | null;
  createdAt: string;
};

export type UltimaModificacaoParticipante = {
  email: string;
  outcome: ParticipanteAuditOutcome;
  createdAt: string;
};
