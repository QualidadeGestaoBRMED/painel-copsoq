# Envio de convite por participante — o que o painel precisa da API

Pedido de contrato para a API COPSOQ (`{API_HOST}/api/v2`, tag "Participantes"). Cobre o que a tela de participantes precisa para separar **respondeu / enviado / não enviado** e, em "Não receberam", **dizer a causa da falha em cada card**.

> **Este documento é o PEDIDO, e o pedido foi atendido de outra forma.** O contrato
> real saiu — dois endpoints, `GET /participante/{avaliacao_id}` com
> `last_notification[]` e `GET /participante/{avaliacao_id}/{participante_id}/history`
> — e ele **não** tem a forma pedida aqui. Divergências que importam:
>
> | Pedido aqui | Entregue |
> |---|---|
> | `delivery`, objeto por canal | `last_notification[]`, array com um item por canal já usado |
> | `status` minúsculo, 5 valores (`not_sent`/`queued`/`sent`/`delivered`/`failed`) | MAIÚSCULO, 7 valores (`NOT_SENT`/`PENDING`/`SENT`/`DELIVERED`/`TEMPORARY_FAILURE`/`PERMANENT_FAILURE`/`REJECTED`) |
> | `failure_code` com 6 códigos | 8 códigos, incluindo `blocked_by_recipient`, `blocked_by_provider`, `expired`, `channel_unavailable` |
> | histórico sem endpoint | endpoint próprio, com `detail`, `provider` e `retries` |
> | `status` e `failure_code` fechados | **strings abertas** — valor novo pode aparecer sem versionar a API |
>
> Os dois vocabulários são **incompatíveis**, não sinônimos: quem codificar contra
> as tabelas abaixo escreve comparação que nunca casa. Para o que valeu, ver o
> contrato real e `participantes-crud.md`. Esta página fica como registro do que
> foi pedido e por quê — o "por quê" continua valendo, os nomes não.

Hoje nada disso existe no contrato: o painel já tem a UI pronta e degrada em silêncio (§6). Só falta o dado.

## 1. O que a tela mostra

O filtro principal tem três botões — **Todos**, **Respondeu**, **Não Respondeu** (padrão). Dentro de "Não Respondeu" há o subfiltro de convite:

| Recorte | Significado para o operador | Ação que ele toma |
|---|---|---|
| Respondeu | já respondeu a pesquisa | nenhuma (a linha só permite "Ver") |
| Não Respondeu · **Receberam** | o convite chegou e a pessoa não respondeu | cobrar / reenviar |
| Não Respondeu · **Não receberam** | o convite **não chegou** — nunca saiu ou falhou | corrigir o contato ou disparar |

Em "Não receberam", cada card exibe **por que não chegou**. Sem isso o recorte não serve: "não recebeu" por falta de disparo e "não recebeu" porque o e-mail não existe pedem ações opostas.

## 2. Campos pedidos na listagem

`GET /api/v2/participante/{avaliacao_id}` — acréscimos a cada item (o resto segue igual):

```jsonc
{
  "id": "3f2b1c44-…",
  "responded": false,          // já existe

  "invites_sent": 2,           // total de disparos já feitos; 0 = nunca enviado
  "last_invite_at": "2026-08-24T13:02:11Z",   // opcional

  "delivery": {                // estado por canal, do último disparo daquele canal
    "email": {
      "status": "failed",
      "at": "2026-08-24T13:02:12Z",
      "failure_code": "invalid_address",
      "failure_message": "Caixa inexistente no domínio empresa.com.br",
      "retriable": false
    },
    "whatsapp": { "status": "not_sent" }
  }
}
```

| Campo | Tipo | Obrigatório | Para quê |
|---|---|---|---|
| `invites_sent` | `int ≥ 0` | sim | rótulo do botão (`Enviar` × `Reenviar`) e recorte enviado/não enviado |
| `last_invite_at` | `datetime \| null` | não | contexto no botão e no modal ("último envio em…") |
| `delivery.<canal>.status` | enum (§3) | sim | recorte "Receberam" × "Não receberam" |
| `delivery.<canal>.at` | `datetime \| null` | não | quando aquele canal mudou de estado |
| `delivery.<canal>.failure_code` | enum (§3) | sim quando `failed` | rótulo estável da causa |
| `delivery.<canal>.failure_message` | `string` (pt-BR) | não | texto exibido no card; é o que o operador lê |
| `delivery.<canal>.retriable` | `bool` | não | se adianta reenviar sem corrigir o cadastro |

Canais são os mesmos de `channels`: `email` e `whatsapp`. Canal sem contato cadastrado pode vir ausente ou como `not_sent`.

## 3. Enums

**`status`** (por canal):

| Valor | Quando |
|---|---|
| `not_sent` | nunca houve tentativa neste canal |
| `queued` | aceito pelo provedor, ainda sem resultado |
| `sent` | saiu do provedor, sem confirmação de entrega |
| `delivered` | entrega confirmada |
| `failed` | tentou e não chegou — exige `failure_code` |

**`failure_code`** — lista curta e estável; o painel mapeia cada um para um rótulo próprio e usa `failure_message` quando existe:

| Código | Significado |
|---|---|
| `no_contact` | não há e-mail/telefone para o canal |
| `invalid_address` | endereço ou número inválido |
| `bounced` | rejeitado pelo servidor do destinatário |
| `not_on_whatsapp` | número sem WhatsApp |
| `opted_out` | destinatário bloqueou ou descadastrou |
| `rate_limited` | recusado por limite do provedor |
| `provider_error` | falha do provedor (SMTP/Infobip) |
| `unknown` | falhou sem causa identificável |

Código novo não quebra a tela: o que não estiver na lista cai no texto de `failure_message`, e sem ele em "motivo não informado pela API".

## 4. Como a tela deriva cada recorte

Regra fechada, para os dois lados combinarem:

```
respondeu        := responded == true
enviado          := invites_sent > 0
recebeu          := algum canal com status in (delivered, sent)
nao_recebeu      := !recebeu   → o card mostra a causa:
                      · algum canal failed  → failure_message do canal (ou rótulo do failure_code)
                      · todos not_sent      → "nenhum envio feito"
                      · algum queued        → "envio em andamento"
```

`sent` conta como recebido porque nem todo canal confirma entrega; se `delivered` for confiável nos dois canais, dá para apertar a regra depois.

## 5. Endpoint de envio

O painel já chama, por participante e com os canais escolhidos no modal:

```
POST /api/v2/participante/{participante_id}/enviar
{ "channels": ["email", "whatsapp"] }
```

Resposta esperada (200) — o mesmo formato de §2, para a linha atualizar sem recarregar a lista:

```jsonc
{ "invites_sent": 3, "last_invite_at": "…", "delivery": { "email": { "status": "sent", "at": "…" } } }
```

- **Falha parcial é 200**, não erro: um canal que sai e outro que falha voltam no `delivery`, cada um com seu status. Erro só quando nada foi disparado.
- **422** para canal sem contato ou canal fora do enum; **409** para participante que já respondeu, está inativo ou pesquisa fora da coleta.
- Escopo sugerido: `participants:send` (os outros quatro já são isolados).

## 6. Enquanto o contrato não sai

O painel não inventa estado. Com os campos ausentes:

- botão fica em **Enviar** (nunca "Reenviar" — supor reenvio sem dado é pior que não saber);
- subfiltro **Receberam / Não receberam** aparece **desabilitado**, com o motivo no `title`, e o recorte cai em "Todos";
- ninguém é classificado como "não recebeu" por omissão.

A adaptação é em um ponto só: `contagemEnvios()` em [participante-form.service.ts](../src/core/services/participante-form.service.ts) e o campo provisório `invites_sent?: number | null` em [participante.ts](../src/types/participante.ts). O caminho HTTP do envio vive em `enviarConvite()` no [repositório](../src/core/repositories/participante-remote.repository.ts) — se rota ou corpo mudarem, muda só ali.

## 7. Em aberto com o backend

1. `delivery` é do **último disparo por canal** ou do último disparo geral? A tela assume por canal.
2. Existe estado assíncrono? Se o resultado só chega por webhook/callback do provedor, o `status` na listagem pode nascer `queued` e mudar depois — a tela precisa saber se vale reconsultar.
3. `invites_sent` conta **disparos** ou **mensagens** (um envio para os dois canais é 1 ou 2)? A tela lê como disparos.
4. Enviar para quem já respondeu deve ser recusado pela API (409) ou é só regra do painel?
