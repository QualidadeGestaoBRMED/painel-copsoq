# Quórum da pesquisa — visualização ao vivo

Descreve como o painel exibe o **quórum** de uma pesquisa COPSOQ dentro do
modal de detalhes (a "árvore" de demandas), consumindo o endpoint ao vivo da
API COPSOQ e caindo no snapshot antigo quando esse endpoint está fora do ar.

## Visão geral

O painel monta o quórum a partir de **duas fontes**, nesta ordem de preferência:

1. **Método novo (ao vivo)** — `GET /api/v2/cards/{card_id}/status-quorum` na
   API COPSOQ. Calcula o quórum a partir da tabela `participantes` (quem de fato
   respondeu) e permite simular políticas de amostragem e agrupamentos sem
   alterar nada em processamento.
2. **Método antigo (snapshot)** — o `quorumData` já pré-calculado que vem no
   snapshot do dashboard (`PesquisaSnapshotItem.quorumData`), sempre no formato
   **por setor · padrão**. Serve de pintura instantânea e de **fallback**.

Regra de decisão: **se a API responde, usa o ao vivo; se está fora do ar, cai no
snapshot** (forçando a vista default por setor/padrão).

## Onde aparece

Dentro de `DashboardDetailsModal`, em cada demanda que tem uma pesquisa COPSOQ
vinculada (`demand.copsoqCardIds`). O componente é
[`QuorumLivePanel`](../src/components/dashboard/quorum-live-panel.tsx).

O `card_id` enviado à API é o **card da pesquisa COPSOQ** (o mesmo id do link
"Pesquisa: N" no modal), não o card da empresa/execução.

## Aliases (o usuário nunca digita o parâmetro cru)

A UI e a URL do painel usam nomes curtos; só o servidor traduz para os
parâmetros crus da API. Definidos em
[`quorum.constants.ts`](../src/core/constants/quorum.constants.ts).

| Controle na UI | Alias (client/URL) | Parâmetro da API (`agrupamento` / `politica_amostragem`) |
| --- | --- | --- |
| Por setor *(default)* | `setor` | `por_ghe_setor` |
| Por GHE | `ghe` | `por_ghe` |
| Geral | `geral` | `geral` |
| Padrão *(default)* | `padrao` | `padrao` |
| Híbrida | `hibrida` | `hibrida` |

Alias inválido → **400** na rota do painel, antes de tocar a API externa.

## Fluxo da requisição

```
QuorumLivePanel (client)
  └─ fetch /api/quorum?cardId=&vista=&politica=      ← aliases amigáveis
       └─ withAuthenticatedRoute (sessão Google obrigatória)
       └─ rate limit 30/min por usuário (espelha o limite da API)
       └─ resolveVista/resolvePolitica: alias → parâmetro cru
       └─ fetchQuorumStatus (server-only, injeta X-API-Key)
            └─ GET {BASE}/api/v2/cards/{id}/status-quorum?agrupamento=&politica_amostragem=
```

- Rota proxy: [`src/app/api/quorum/route.ts`](../src/app/api/quorum/route.ts)
- Cliente server-only: [`src/core/repositories/quorum-remote.repository.ts`](../src/core/repositories/quorum-remote.repository.ts)

A `X-API-Key` **nunca** vai para o client — fica só no servidor.

## Comportamento de fallback

No `QuorumLivePanel`:

- **Carga inicial** — pinta o snapshot na hora (se houver) e dispara o fetch ao
  vivo. O aviso de indisponível **não** aparece durante essa carga.
- **API respondeu 200** → usa o dado ao vivo (`source = "live"`); os toggles de
  vista/política ficam habilitados.
- **API fora do ar** (erro de rede ou HTTP **≥ 500**, incluindo o 502 que a rota
  devolve quando a API externa dá 401/500) → cai no snapshot
  (`source = "fallback"`), **força vista por setor · padrão**, desabilita os
  toggles e mostra o aviso com um botão **"Tentar novamente"**.
- **API no ar, mas sem dado** (404/422/429 — ex.: webhook ainda não rodou) →
  mostra a mensagem da própria API, **sem** mascarar com o snapshot antigo.
- **Sem snapshot e API fora do ar** → mostra a mensagem de erro.

Guarda contra corrida: cada troca de toggle incrementa um `seq`; só a última
requisição aplica seu resultado (as anteriores são abortadas).

## Configuração (env)

O endpoint fica na mesma API COPSOQ do reenvio. As credenciais próprias são
**opcionais** — se ausentes, caem nas do reenvio.

```bash
# Opcional: se ausente, usa REENVIO_API_BASE_URL / REENVIO_API_KEY.
QUORUM_API_BASE_URL=https://copsoq-quest-api.onrender.com
QUORUM_API_KEY=...
```

Para desenvolvimento apontando a API local, basta:

```bash
QUORUM_API_BASE_URL=http://localhost:8000   # ajuste a porta
# QUORUM_API_KEY só se a API local usar uma chave diferente da de produção
```

> Next lê o `.env` só no boot — reinicie o `npm run dev` após editar.
