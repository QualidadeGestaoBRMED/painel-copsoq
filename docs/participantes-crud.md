# CRUD de participantes no painel

Como o painel consome os 5 endpoints de participante da API COPSOQ (contrato STC-242) e onde a tela vive.

## Onde fica

Rota própria: **`/participantes?cardId=<card COPSOQ>`**, no mesmo formato do reenvio. O caminho normal é o modal de detalhes do card → **Roadmap unificado** → demanda → etapa **Pesquisa NR 01** → menu **⋮** no fim da linha → **Participantes**, que navega **na mesma aba** já com o `cardId`. **Reenvio** fica no mesmo menu e faz o mesmo desde então — abria em nova aba, o que jogava o operador para fora do painel sem volta. Os dois itens são nomeados pela tela que abrem, não pela ação: quem dispara é a tela de destino. Quem chega em `/participantes` sem id informa o card na própria tela.

O **Voltar** devolve o painel como estava — filtros, página de KPI e o modal aberto no mesmo card. Como navegar desmonta o dashboard e o React perde esse estado, a saída grava um snapshot em `sessionStorage` ([src/lib/dashboard-return-state.ts](../src/lib/dashboard-return-state.ts)) que o painel consome uma única vez ao montar; sem snapshot (URL direta, favorito), o Voltar é um link comum para `/dashboard`.

Os **dados** do painel não são relidos nessa volta: ficam num cache de módulo em [dashboard-page-client.tsx](../src/app/dashboard-page-client.tsx), porque a leitura completa do snapshot é de ~5 MB (segundos no Neon). Ao voltar, só o carimbo de tempo é conferido (`GET /api/dashboard-cache?meta=1`) e a fotografia é recarregada em silêncio apenas se o cron gravou algo novo.

O `avaliacao_id` do contrato é o **card da pesquisa COPSOQ** — o mesmo id usado pelo quórum e pelo reenvio (`demand.copsoqCardIds[0]`). Por isso o escopo da tela é a pesquisa, não a demanda.

A página só exige sessão; escrever continua preso à allowlist (`podeGerenciar`, decidido na API). O painel é o mesmo componente do dashboard, com `alwaysOpen` — na rota dedicada o card já é o assunto da tela, então ele abre e carrega direto (a listagem vem inteira, sem paginação).

## Camadas

| Arquivo | Papel |
|---|---|
| [src/types/participante.ts](../src/types/participante.ts) | tipos espelhando o contrato HTTP (snake_case) |
| [src/core/services/participante-form.service.ts](../src/core/services/participante-form.service.ts) | regras puras: validação, diff do PATCH, tradução de erro, filtro/busca, bloqueios |
| [src/core/repositories/participante-remote.repository.ts](../src/core/repositories/participante-remote.repository.ts) | cliente HTTP (`server-only`) das 5 rotas, com `X-API-Key` |
| [src/lib/participantes-route.ts](../src/lib/participantes-route.ts) | peças comuns das rotas: ids, rate limit, resposta de erro |
| [src/lib/participantes-access.ts](../src/lib/participantes-access.ts) | allowlist de quem gerencia |
| `src/app/api/participantes/**` | BFF autenticado (a chave da API nunca vai ao browser) |
| [src/components/dashboard/participantes-panel.tsx](../src/components/dashboard/participantes-panel.tsx) | painel e formulário de criação/edição |
| [src/app/participantes/page.tsx](../src/app/participantes/page.tsx) | rota (gate de sessão, lê `?cardId=`) |
| [src/app/participantes-page-client.tsx](../src/app/participantes-page-client.tsx) | moldura da rota: cabeçalho, escopo e busca de card |
| [src/lib/dashboard-return-state.ts](../src/lib/dashboard-return-state.ts) | snapshot da tela do painel para o Voltar |

## Rotas do painel → rotas da API

```
GET   /api/participantes?cardId=123                → GET   /api/v2/participante/123
GET   /api/participantes/{uuid}?cardId=123         → GET   /api/v2/participante/123/{uuid}
POST  /api/participantes        {cardId, ...}      → POST  /api/v2/participante/123
PATCH /api/participantes/{uuid} {campos alterados} → PATCH /api/v2/participante/{uuid}
POST  /api/participantes/{uuid}/desativar          → POST  /api/v2/participante/{uuid}/desativar
POST  /api/participantes/{uuid}/enviar  {channels}  → POST  /api/v2/participante/{uuid}/enviar   (contrato pendente)
```

O **disparo por participante é o reenvio individual**: a rota do lote recortada por `?participant_id=`, com `?channel=` opcional para restringir a um canal.

```
GET  /api/participantes/{uuid}/reenvio?cardId=[&canal=]  → GET  /api/v2/participantes/{cardId}/reenvio?participant_id=[&channel=]
POST /api/participantes/{uuid}/reenvio {cardId, canal?}  → POST /api/v2/participantes/{cardId}/reenvio?participant_id=[&channel=]
```

> **`POST /participante/{uuid}/enviar` foi removido.** Ele nunca existiu na API — era a forma que a gente supôs enquanto não havia contrato publicado, e chamá-lo respondia **405 Method Not Allowed**. Quem procurar por `enviarConvite` no histórico do repositório vai achar isso. O outcome `participante_convite_enviado` continua no enum, e só para leitura: a trilha tem linhas gravadas com ele. A **situação** do disparo tem: a listagem devolve `invites_sent` e `last_notification[]`, e há histórico por pessoa em `GET /api/v2/participante/{avaliacao_id}/{participante_id}/history`. O pedido original está em [participantes-envio-contrato.md](participantes-envio-contrato.md) e **foi atendido em outra forma** — ver o aviso no topo dele antes de usar aquelas tabelas.

### Situação por canal (`last_notification[]`)

Um item por canal já usado, com o status da **última** mensagem daquele canal — não a pior. Reenvio novo é outra mensagem e começa a própria escada, então o valor oscila entre rodadas de propósito: um bounce de três semanas atrás não descreve o envio de hoje. O painel não guarda isso como monotônico por pessoa.

`status` e `failure_code` são **strings abertas**: valor novo pode aparecer sem versionar a API. O painel decide por conjunto (`STATUS_RECEBIDO`, `STATUS_EM_CURSO`, `FAILURE_NAO_REENVIAR` em [participante-form.service.ts](../src/core/services/participante-form.service.ts)) e cai num caminho neutro no que não conhece — nunca um `switch` exaustivo.

O campo é lido por `notificacoesDe` — ponto único, para ausente (`null`, a API não informa) e vazio (`[]`, nunca notificada) continuarem sendo casos diferentes lá em cima.

**Regra fechada de "recebeu"**, agora com o vocabulário real:

```
recebeu     := algum canal com status in (SENT, DELIVERED)
nao_recebeu := lista vazia (nunca notificada), ou nenhum canal chegou
indefinido  := campo ausente com invites_sent também ausente, ou só status PENDING
```

`SENT` conta como recebido porque no e-mail é o teto observável — o Mandrill não emite evento de entrega no fluxo padrão, e `DELIVERED` só acontece no WhatsApp hoje. Tratar "não é `DELIVERED`" como falha pintaria de vermelho todo e-mail que funcionou.

Campo ausente = a API ainda não informa: aí o recorte degrada para `invites_sent > 0`, que é o comportamento anterior.

### A causa, no formulário

A linha da listagem **não** mostra situação de envio: ela é para achar a pessoa, e um "chegou por e-mail" ali ocupa a largura do contato sem que ninguém vá agir por causa dele. Quem entra no recorte "Não receberam" e abre o participante encontra a causa **ao lado dos canais** — `causasDeEnvio` devolve uma entrada por canal cuja última mensagem não chegou, e o campo que precisa de correção está a dois dedos do aviso.

Cada entrada traz o rótulo do canal, a causa e **o que fazer**:

| Vem da API | Mostra |
|---|---|
| `failure_message` preenchida | o texto dela — é escrito para o operador, na borda, a partir do próprio código |
| só `failure_code` | rótulo do código (`invalid_address` → "endereço inexistente") |
| nem um nem outro | o `status` (`PERMANENT_FAILURE` → "falha permanente"), **sem** conduta |

A conduta sai da tabela do contrato e é o motivo de existirem três falhas separadas em vez de um "falhou" genérico: `invalid_address` pede corrigir o cadastro, `mailbox_unavailable` pede esperar, `blocked_by_recipient` pede **não reenviar**. Código desconhecido mostra a causa e cala sobre a ação — o contrato pede para não inventar causa, e inventar conduta é pior.

Canal que chegou, canal em curso (`PENDING`) e canal nunca usado não geram aviso: não há o que fazer a respeito.

`GET` da listagem devolve `{ participantes, modalidade, podeGerenciar }` — os dois últimos são derivados no servidor para a tela decidir o que oferecer.

## Permissão

Dois níveis, igual ao reenvio:

- **Listagem** (mascarada: `email_preview`, `phone_preview`, `document_preview`): qualquer conta autenticada do painel.
- **Dados reais + criar/editar/desativar**: `ALLOWED_EMAILS_NR_01`. A mesma lista que libera o reenvio — é um perfil operacional só. Vazia ou ausente = ninguém gerencia (fail-closed).

O `GET` unitário está na allowlist porque é ele que devolve CPF, e-mail e telefone sem máscara — e é obrigatório para editar (a listagem mascarada não serve para preencher o formulário).

Rate limit por usuário espelhando os 30 req/min da API: 30/min nas leituras, 20/min nas escritas, 10/min no envio — o único que manda mensagem de verdade para alguém.

### Quem pediu: `X-Operator-Email`

Nas **escritas do cadastro** (criar, editar, desativar) e no **reenvio em lote**, o BFF manda `X-Operator-Email` com o e-mail da sessão. É o que faz a trilha da API gravar a pessoa (`actor_id: "email:joao@…"`) em vez da chave do painel, que é a mesma para todo mundo. Opcional do lado da API, e **não** substitui a `X-API-Key`.

Duas escolhas nossas:

- **Leituras não mandam** — não geram evento, então não há autoria a registrar.
- **O disparo manda também.** A orientação da API é que envio é `sistema`, e ela veio do desenho dela — envio nasceu de worker e webhook, sem requisição atrás. No painel tem pessoa: o disparo sai de um clique, num modal com confirmação, e é o ato com menos desfazer de todos. Mandar é gratuito (o cabeçalho é opcional e ignorado se ela não usar) e no dia em que ela registrar, o autor está lá. Ponto levantado com o time da API.

O valor é validado antes de sair (forma de e-mail, ≤ 254 chars) porque a API responde **400** a cabeçalho torto, e não vale derrubar um cadastro por causa da auditoria: sessão estranha faz o cabeçalho sair de fora e a escrita acontecer, gravando a chave.

**O `actor_id` não é identidade provada.** O e-mail é declarado por quem chama, não verificado — serve para dizer "foi o João que pediu", não para sustentar auditoria formal, e só existe no `/history` (a listagem é situação por canal, não autoria). Eventos anteriores ao cabeçalho continuam `api_key:…`/`sistema` e não há backfill possível. Isso muda quando entrar o SSO; até lá, quando a tela de histórico existir, apresentar como "pedido por", nunca como assinatura.

## Decisões que vêm do contrato

- **Salvar não convida, e salvar abre o envio.** Nem o POST nem o PATCH disparam nada. Em vez de um aviso fixo no formulário, salvar abre **direto o modal de envio** — no cadastro e na edição —, que é quando o operador ainda está pensando naquela pessoa. São duas telas: escolher canal e confirmar.
  Existia uma terceira antes delas, perguntando "enviar agora?". Saiu: era uma tela cujo único conteúdo era responder sim, e quem responde não já tem o "Cancelar" do próprio modal, que não dispara nada. O que ela dizia — "o cadastro foi gravado, nada saiu por causa disso" — virou a primeira linha do modal de envio, para ele não parecer consequência do salvamento.
- **Convidar é ação por participante, e sai só desse ponto.** A linha da listagem **não tem botão de envio**: a oferta vive atrás do salvamento, com confirmação antes de disparar. É diferente do reenvio em lote (`/api/reenvio`), que é por card e escolhe os destinatários pela elegibilidade da API.
- **O operador escolhe o canal, e a rota publicada respeita.** O passo de marcar canal aparece sempre que há mais de um canal liberado — quem não lê e-mail recebe só WhatsApp. Um canal marcado entre vários vira `?channel=`; tudo marcado manda sem o param, que é o padrão da API ("todos os habilitados"). Pedir uma restrição que não restringe nada só abriria caminho para um 422 se o cadastro discordasse do preview.
  **`channel` só restringe, nunca amplia** — tem de estar entre os `canais_habilitados`, senão é 422. Por isso o modal intersecta `canaisDisponiveis` (tem contato) com `item.channels` (está habilitado) antes de montar as caixas: canal desligado no cadastro simplesmente não aparece, com o motivo escrito, em vez de virar um 422 que o operador não sabe resolver. As duas causas de ausência são ditas separadamente — falta de contato pede cadastro, canal desligado pede ligar o canal.
  **O canal não escolhido não vira `NOT_SENT`.** Ele não foi recusado, não foi pedido — então o aviso de causa ao lado dos canais não passa a acusar falha num canal que o operador deixou de fora de propósito.
  **O que isso substituiu:** o contorno anterior era `PATCH channels` antes e depois do disparo, que reescrevia o cadastro para obter um efeito de envio e sujava o histórico com dois `PARTICIPANT_UPDATE` que ninguém pediu.
- **Pergunta antes de oferecer.** No reenvio, o `GET` de elegibilidade roda ao abrir o modal e é porteira: se a API já recusa esta pessoa, o motivo — que é **dela** ("Este participante já respondeu à pesquisa.", "Este participante está desativado.") — aparece antes de o operador escolher canal e confirmar. Condição extra, não substituta: precisa de canal marcado **e** de a API aceitar. `404`/`409` na consulta significam que a listagem está velha, e o painel recarrega sem fechar o modal — o motivo está nele, e o operador não tem o que corrigir. `422` é id que não é UUID: erro nosso, vira 500 e vai para o log do servidor.
- **Enviado não é recebido.** `invites_sent` conta as **ordens** que produziram mensagem — inclusive a que voltou com endereço inexistente. O recorte "Receberam" × "Não receberam" decide pelo status por canal, não pelo contador: decidir pelo contador punha quem levou bounce em "Receberam" e o tirava de "Não receberam", justamente onde essa pessoa precisa aparecer. O subfiltro **abre em "Todos"** — diferente do filtro de cima, que abre em "Não Respondeu": recortar sozinho esconderia parte da lista de trabalho sem o operador ter pedido, e o recorte depende de um dado que a API pode não informar.
- **Canal recusado avisa, não barra — e `retriable` não decide nada.** `REJECTED`, `blocked_by_recipient` e `blocked_by_provider` aparecem como aviso no modal de envio, com o motivo, e o canal **continua marcável**. O motivo é temporal: `last_notification` descreve a mensagem que foi para o **contato antigo**, e quem abre esta tela costuma estar corrigindo justamente aquele contato — barrar pela recusa do número velho trancaria a tela no caso que ela existe para resolver. O mesmo vale para quem se descadastrou e voltou a consentir por fora: quem sabe disso é o operador.
  `retriable` não entra em nenhuma decisão da interface. Ele diz se a **mensagem anterior** valeria a pena repetir como estava, e essa resposta deixa de valer no instante em que o contato muda — que é o instante em que este painel dispara. O que continua barrando é o que não tem a ver com recusa: já respondeu, foi excluído, não tem contato nenhum.
- **Excluir = desativar, e some da tela.** A ação existe na UI com o nome que o operador usa ("Excluir"), dentro do modal de edição e sem destaque, porque é definitiva — não há endpoint de reativar. A confirmação exige **digitar o nome do participante** (padrão de exclusão de repositório), não um segundo clique. Depois de excluído, o participante **não aparece mais em nenhum filtro** (nem em "Todos", nem na busca) e sai do contador do cabeçalho; no log da trilha a ação é registrada como "excluído", embora o endpoint e o enum gravado continuem sendo `desativar`/`participante_desativado`.
- **Contato é opcional.** Nem e-mail nem celular são exigidos, na criação ou na edição — a API passou a aceitar participante sem nenhum dos dois, e ele entra no roster e no quórum normalmente. É o caso de quem responde pelo QR Code, identificando-se pelo documento na entrada. Para quem não tem contato, `channels` vem `[]`: não é erro nem estado a corrigir, é consequência. O que essa pessoa não tem é disparo — cada envio grava `NOT_SENT`/`no_contact`, e é isso que a tela mostra ao lado dos canais para explicar por que ela nunca recebeu.
- **Apagar o último contato manda `channels: []` junto.** Obrigatório, não zelo: a API recusa com 422 o caso incoerente — contato apagado com o canal dele ainda pedido (apagar o telefone e deixar `channels: ["whatsapp"]`). `buildPatchPayload` reconcilia os canais sempre que o contato muda nesta edição, inclusive quando o resultado é lista vazia — testar a lista nova por "verdadeira" é o que derrubava justamente o caso vazio. String vazia continua sendo 422 do outro lado: o único jeito de apagar é `null` explícito.
- **Lotação é obrigatória no cadastro.** GHE, setor e função são exigidos na criação (a API aceita vazio — a regra é do painel), com `*` no rótulo. Na edição não são cobrados: campo ausente no PATCH preserva o valor atual, então exigir os três reprovaria uma edição legítima de outro campo.
- **Documento é obrigatório em qualquer pesquisa.** Regra do painel, mais estrita que a da API (que só cobra em campanha por CPF): vale na criação e na edição — sem documento preenchido não há como salvar. O campo é marcado com `*` e a validação bloqueia o envio; a modalidade da campanha não entra na conta.
- **Bloqueio vira leitura, não porta fechada.** `responded: true` ou `active: false` impedem editar, mas não consultar: o ícone da linha troca do lápis para o de credencial e abre o mesmo formulário em modo somente leitura (campos `readOnly` para dar para copiar CPF/contato, sem botão de salvar, com o motivo do bloqueio no topo). Continua exigindo allowlist, porque é o `GET` unitário que alimenta a tela.
  Avaliação fora da coleta **não é detectável** antes de tentar: a API só recusa no 409. O `detail` dela cita o id do card
  e o enum interno ("Avaliação 1323997823 não está em_andamento"), então esse caso é reescrito em
  `parseParticipanteApiError` para "Esta pesquisa já seguiu para a próxima fase — não é mais possível incluir ou editar
  participantes." Só `em_andamento` aceita escrita; `em_avaliacao`, `finalizado` e `arquivado` são fases posteriores e
  `invalido` é card sem pesquisa válida — quando a API informa qual é o status atual, a fase é nomeada na mensagem.
- **A listagem não tem tag de identificação.** Ela marcava com badge qualquer `identifier_type` diferente de `dt`, o que
  punha um "cpf" em toda linha de campanha por CPF (`cpf_gate`) — modalidade da pesquisa, não característica da pessoa;
  depois ficou restrita a `passaporte`, e agora não existe mais. O documento em si já aparece na linha (`doc …`, via
  `document_preview`) e o tipo dele não muda nada do que o operador faz ali. `identifier_type` segue no tipo porque
  `inferModalidade` o lê.
- **GHE é código, não número.** Os formatos aceitos são `1`, `01`, `1.1`, `1.A`, `1.1A`, `01.1.B`: níveis separados por
  ponto, cada nível com dígitos, uma letra, ou dígitos seguidos de letra, e o primeiro sempre começando em dígito
  (`GHE_FORMATO`). O valor trafega como **texto** de ponta a ponta — `Number("01")` perderia o zero que identifica o
  grupo e `Number("1.A")` é `NaN`. Minúscula é normalizada para maiúscula na entrada (`1.a` e `1.A` são o mesmo
  agrupamento, e aceitar os dois criaria dois), e a caixa digitada não conta como alteração no diff do PATCH. Não há
  limite de níveis: os exemplos param em três, mas recusar um quarto seria inventar regra.
- **Não existe limpar campo.** O formulário avisa ao vivo quais campos esvaziados serão preservados, e um PATCH que só teria "limpezas" é recusado antes de sair.
- **Modalidade da campanha não é exposta.** É inferida pelo `identifier_type` de quem já está cadastrado (pesquisa sem ninguém importado fica "desconhecida") e o `GET` da listagem ainda devolve o campo, mas **a tela não consome mais**: desde que o documento passou a ser obrigatório sempre, a modalidade deixou de mudar qualquer decisão da UI.
- **Filtro e busca são do cliente.** A API não pagina nem filtra; a busca ignora acento/caixa e cobre nome, setor, função, GHE e os previews.
- **Celular.** O campo tem máscara ao vivo `+55 (11) 99999-9999` — só exibição, `formatTelefone`. O que sai é o E.164 de `normalizePhone`, que descarta a pontuação. Como a máscara já nasce com `+55`, um número pela metade pareceria E.164 válido: `normalizePhone` passou a exigir DDD + 8 ou 9 dígitos no caso brasileiro, e devolve o valor cru (reprovado pela validação) quando está incompleto. DDI diferente de 55 passa intocado, para não impedir número estrangeiro.
- **`document` vai como digitado.** A API detecta CPF vs passaporte pela estrutura — o painel não sanitiza. A máscara de `formatDocumento` é só de **exibição** (CPF de 11 dígitos vira `000.000.000-00`; passaporte e preview mascarado passam intactos), e por isso o diff do PATCH compara documento formatado dos dois lados: abrir e salvar não pode reescrever o campo só porque a tela mostra a pontuação.
- **422 campo a campo.** `loc` vira nome do campo e `ctx.error` é preferido ao `msg` (que vem com o prefixo `"Value error, "`). `body_recebido` nunca é exibido.
- **401/403/5xx da API viram 502** com mensagem de configuração: é problema do servidor, não do operador.

## Lacunas conhecidas (não contornar sem falar com o backend)

1. Não existe reativar participante.
2. Não existe delete real (só soft-delete).
3. Listagem sem paginação/filtro/busca.
4. Modalidade da campanha não exposta.
5. Status da avaliação não exposto nesta API — não há como desabilitar a escrita antes de tentar.
6. Criar não dispara convite.
7. Envio por participante sem contrato: não há como saber quantos disparos uma pessoa já recebeu, se o convite chegou, nem por que falhou — ver [participantes-envio-contrato.md](participantes-envio-contrato.md).
