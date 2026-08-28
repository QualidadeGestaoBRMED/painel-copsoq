// Tipos do CRUD de participantes da API COPSOQ (contrato STC-242,
// `{API_HOST}/api/v2`, tag "Participantes"). Espelham o contrato HTTP em
// snake_case — nada de renomear campo aqui, para o payload que sai do painel
// ser exatamente o que a API documenta.

export type ParticipanteCanal = "email" | "whatsapp";

// Situação da ÚLTIMA mensagem de um canal (contrato do histórico, §Vocabulários).
// `| (string & {})` não é enfeite: o contrato diz que valor novo pode aparecer sem
// versionar a API, então o tipo mantém o autocomplete dos conhecidos e continua
// aceitando o que não conhecemos. Consequência prática: nada de `switch`
// exaustivo — o painel decide por conjunto (`STATUS_*` em
// participante-form.service.ts) e cai num caminho neutro no que sobrar.
export type ParticipanteNotificacaoStatus =
  | "NOT_SENT"
  | "PENDING"
  | "SENT"
  | "DELIVERED"
  | "TEMPORARY_FAILURE"
  | "PERMANENT_FAILURE"
  | "REJECTED"
  | (string & {});

// Por que falhou, vocabulário estável — mesma regra de string aberta.
export type ParticipanteFailureCode =
  | "invalid_address"
  | "mailbox_unavailable"
  | "blocked_by_recipient"
  | "blocked_by_provider"
  | "expired"
  | "no_contact"
  | "channel_unavailable"
  | "transport_error"
  | (string & {});

// Um item por canal já usado. `retriable` e `failure_message` são derivados de
// `status`/`failure_code` na borda da API — não podem divergir deles, e o painel
// ramifica pelo código, não pelo texto.
export type ParticipanteNotificacao = {
  channel: ParticipanteCanal | (string & {});
  status: ParticipanteNotificacaoStatus;
  status_at?: string | null;
  retriable?: boolean | null;
  failure_code?: ParticipanteFailureCode | null;
  failure_message?: string | null;
};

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
  // Quantas ORDENS de disparo alcançaram esta pessoa — número dela, não de cada
  // canal: uma rodada que saiu por e-mail e WhatsApp é um convite, não dois, e
  // rodada que não produziu mensagem nenhuma não conta. Não somar nada entre
  // canais para chegar nele. A leitura passa só por `contagemEnvios`; ausente =
  // desconhecido, e a tela não troca o botão para "Reenviar" por conta própria.
  invites_sent?: number | null;
  // Situação da última mensagem de cada canal já usado. Lista vazia = nunca
  // notificada, que é diferente de "notificada e falhou"; campo ausente = a API
  // ainda não informa (aí o painel cai no `invites_sent`).
  //
  // É a ÚLTIMA, não a pior: reenvio novo é outra mensagem e começa a própria
  // escada, então o valor oscila entre rodadas de propósito — um bounce de três
  // semanas atrás não descreve o envio de hoje. Nada de guardar isto como
  // monotônico por pessoa.
  last_notification?: ParticipanteNotificacao[] | null;
  // `false` = a API não tem dado suficiente para afirmar "recebeu"/"não
  // recebeu" desta pessoa — avaliação criada antes de 22/06/2026, sem nenhum
  // registro de notificação. Ausente ou `true` = pode confiar no indicador
  // normalmente. `recebeuConvite` responde `null` (não "não recebeu") quando
  // vem `false`, para o subfiltro não afirmar algo que pode ser falso.
  coverage_reliable?: boolean;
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
  // Ninguém mais grava este: era a rota provisória `/enviar`, substituída pelo
  // reenvio individual publicado. Fica no enum porque a trilha já tem linhas com
  // ele, e o histórico precisa continuar sabendo traduzi-las.
  | "participante_convite_enviado"
  | "participante_reenvio_individual";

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

// ---------------------------------------------------------------------------
// Histórico por pessoa — `GET /participante/{avaliacao_id}/{participante_id}/history`.
//
// Linha do tempo única de propósito: notificação, ordem de cadastro e
// reprocessamento da avaliação vêm da mesma lista, em ordem cronológica
// (**mais antigo primeiro** na API), para o painel não ter que costurar três
// consultas. Não é a nossa trilha (`reenvio_audit`): esta é a da API, e é a
// única que conhece disparo automático, canal e motivo do provedor.
// ---------------------------------------------------------------------------

// Os enums estão escritos, mas todos com `| (string & {})`: o contrato avisa que
// valor novo pode aparecer sem versionar a API. Mesma regra de
// `ParticipanteNotificacaoStatus` — o autocomplete conhece os documentados e o
// tipo continua aceitando o que não conhecemos, sem `switch` exaustivo em lugar
// nenhum.
export type ParticipanteHistoricoEvento = {
  // Quando aconteceu. É a ordenação da lista (a API entrega do mais ANTIGO para
  // o mais novo; a tela inverte).
  at: string;
  // De qual tabela o evento veio.
  kind: "assessment" | "notification" | "order" | "processing" | (string & {});
  // O que aconteceu. `EVALUATION_CREATE` é o nascimento da campanha e vem no
  // histórico de todo mundo dela — não confundir com `PARTICIPANT_CREATE`.
  type:
    | "EVALUATION_CREATE"
    | "EVALUATION_PROCESSING"
    | "PARTICIPANT_CREATE"
    | "PARTICIPANT_UPDATE"
    | "PARTICIPANT_DELETE"
    | "NOTIFICATION_SEND"
    | "NOTIFICATION_RESEND_BULK"
    | "NOTIFICATION_RESEND_INDIVIDUAL"
    | (string & {});
  // `participant` = evento desta pessoa; `assessment` = da avaliação inteira,
  // que aparece aqui só como contexto.
  scope: "participant" | "assessment" | (string & {});
  // Quem pediu: `email:<pessoa>` (quando o `X-Operator-Email` foi enviado),
  // `api_key:<id>` ou `sistema`. **Não é identidade provada** — o e-mail é
  // declarado por quem chama. A tela apresenta como "pedido por".
  actor_id: string;
  // Os cinco abaixo são só de `kind: "notification"` — nulos em todo o resto.
  channel?: ParticipanteCanal | (string & {}) | null;
  // Quem afirmou o status.
  provider?: "mandrill" | "smtp" | "infobip" | (string & {}) | null;
  // Tentativas de TRANSPORTE da mesma mensagem. Reenvio de negócio é outro
  // evento, não um incremento aqui.
  retries?: number | null;
  // `null` = não há falha a reenviar; `true` = reenviar pode resolver; `false` =
  // não resolve. **A tela não decide nada com ele**, pela mesma razão do modal de
  // envio: ele descreve a mensagem que foi para o contato ANTIGO, e essa resposta
  // deixa de valer no instante em que o contato muda. A conduta que a tela mostra
  // sai do `failure_code`, que não caduca.
  retriable?: boolean | null;
  // Por que falhou, no MESMO vocabulário de `last_notification` — mesmos códigos,
  // mesmos textos. `null` com status de falha é caso real: o provedor não deixou
  // motivo legível. Isso é "sem motivo conhecido", nunca sucesso.
  failure_code?: ParticipanteFailureCode | null;
  // A causa já escrita em português para o operador, na borda da API, a partir do
  // próprio código. Quando vem, ganha do rótulo local.
  failure_message?: string | null;
  // Dois vocabulários, escolhidos pelo `kind` — não misture. Em `notification` é
  // o de `ParticipanteNotificacaoStatus`; em `processing`, `STARTED`, `SUCCESS`,
  // `ERROR` ou `BLOCKED`. Sempre nulo em `order` e `assessment`.
  status?: string | null;
  status_at?: string | null;
  // Contexto do evento, e o formato depende do `kind`/`type`. Saco de chaves
  // opcional: chave nova pode aparecer sem aviso e nenhuma é garantida.
  //
  //   EVALUATION_CREATE                {}
  //   PARTICIPANT_CREATE/UPDATE        { fields: string[], values: {…} }
  //   PARTICIPANT_DELETE               {}
  //   NOTIFICATION_SEND                { fluxo: "aep"|"aet", link_generico: boolean }
  //   NOTIFICATION_RESEND_*            { fluxo: "reenvio", elegiveis: number }
  //   EVALUATION_PROCESSING            { total_respostas, quorum_atingido,
  //                                      arquivos_anexados?, avisos: string[],
  //                                      erro: string|null }
  //
  // Em `fields`/`values`: `email`, `telefone_e164` e `documento` aparecem em
  // `fields` e **nunca** em `values`. `nome` passou a vir em `values`, mas a
  // mudança **não é retroativa** — ordem antiga tem `nome` em `fields` sem valor,
  // então a leitura parte de `fields` e usa `values` quando houver.
  payload?: Record<string, unknown> | null;
};

export type ParticipanteHistorico = {
  avaliacao_id: number;
  participante_id: string;
  events: ParticipanteHistoricoEvento[];
};
