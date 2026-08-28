# Painel NR-01 — Grupo BR MED

Painel de acompanhamento das demandas **NR-01 (riscos psicossociais)** sobre o processo do Pipefy (BRH-Q&G-PO-008), com as operações das pesquisas **COPSOQ**: quórum ao vivo, reenvio de convite e cadastro de participantes. É uma camada de leitura — o painel não executa automação no processo, exceto as ações COPSOQ, que chamam a API do time COPSOQ.

Mapa do projeto (estrutura de pastas, fluxo de dados, convenções): [CONTEXT.md](CONTEXT.md).

### Como rodar

```bash
npm install
cp .env.example .env   # preencha os valores
npm run dev
```

Abra `http://localhost:3000`. Sem `DATABASE_URL` e `PIPEFY_TOKEN` o dashboard sobe vazio.

### Comandos

```bash
npm run dev      # desenvolvimento
npm run build    # build de produção
npm run start    # servir o build
npm run lint     # ⚠️ quebrado: `next lint` saiu no Next 16 e vira "abrir a pasta ./lint"
npm test         # vitest
npm run sync     # sincroniza o snapshot ⚠️ grava no Neon de PRODUÇÃO
```

#### Semear uma pesquisa que não existe no Pipefy (dev)

Para exercitar reenvio e cadastro de participantes contra uma avaliação que só
existe no banco da API COPSOQ, sem card no Pipefy:

```bash
npm run seed:card -- --card-id=<id da avaliação>          # ensaio: só descreve
npm run seed:card -- --card-id=<id> --empresa="X" --yes   # grava
npm run seed:card -- --card-id=<id> --remove --yes        # limpa
```

Ele injeta no snapshot uma linha clonada de uma real (marcada `SEED DEV`,
empresa `ZZ TESTE <id>`) e o item de pesquisa vinculado a ela, que é o que faz o
card aparecer no modal do painel. Sem `--yes` nada é gravado, e o comando sempre
imprime o host de destino — **`DATABASE_URL` costuma apontar para o Neon de
produção**. O próximo `npm run sync` apaga a linha semeada.

As duas telas também abrem direto por URL, sem depender do snapshot:
`/participantes?cardId=<id>` e `/reenvio?cardId=<id>`. O único ponto que exige
o card no Pipefy é o **disparo** do reenvio (`POST /api/reenvio`), que confirma
o card antes de mandar.

### Telas

| Rota | O que é |
|---|---|
| `/dashboard` | painel: KPIs, tabela operacional, modal de detalhes do card, assistente IA |
| `/reenvio?cardId=<card COPSOQ>` | reenvio do convite de uma pesquisa |
| `/participantes?cardId=<card COPSOQ>` | cadastro/edição dos participantes de uma pesquisa |

As duas últimas são acessadas pelo modal do dashboard (etapa **Pesquisa** do Roadmap) e voltam para ele com o painel como estava.

### Variáveis de ambiente

Lista completa e comentada em [.env.example](.env.example); a tabela de referência está em [CONTEXT.md §6](CONTEXT.md). O mínimo por área:

| Área | Variáveis |
|---|---|
| Login Google | `AUTH_SECRET` (ou `NEXTAUTH_SECRET`), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` |
| Dados do painel | `PIPEFY_TOKEN`, `DATABASE_URL` (Neon) |
| Assistente IA | `OPENAI_API_KEY` |
| Operações COPSOQ | `BASE_URL_API_NR_01`, `API_KEY_NR_01`, `ALLOWED_EMAILS_NR_01` |
| Cron por HTTP | `CRON_SECRET` |

Dois níveis de acesso: **login** libera leitura para qualquer conta `@grupobrmed.com.br`; **`ALLOWED_EMAILS_NR_01`** (e-mails separados por vírgula) libera operar — disparar reenvio, ver CPF/e-mail/telefone reais e criar/editar participante. Vazia ou ausente = ninguém opera.

### Atualização do snapshot

O snapshot do dashboard é regravado pelo GitHub Actions em [.github/workflows/sync-dashboard.yml](.github/workflows/sync-dashboard.yml), **a cada 30 minutos** (`5,35 * * * *`), rodando `npm run sync` direto como script Node — o sync leva ~11 min, muito acima do `maxDuration=300s` de uma função serverless.

Secrets exigidos no repositório do GitHub: **`DATABASE_URL`** e **`PIPEFY_TOKEN`** (o job falha na hora se faltar um).

A rota `GET /api/cron/sync-dashboard` (Bearer `CRON_SECRET`) faz o mesmo trabalho e continua disponível para disparo manual, mas nenhum agendador a chama — ela é limitada pelos 300s da serverless.

### Documentação

- [CONTEXT.md](CONTEXT.md) — mapa do projeto para devs e agentes.
- [docs/regras-de-negocio.md](docs/regras-de-negocio.md) — regras do NR-01 em detalhe.
- [docs/brh-qg-po-008-fluxo-pipefy.md](docs/brh-qg-po-008-fluxo-pipefy.md) — fluxo oficial no Pipefy.
- [docs/kpis-calculo-e-campos.md](docs/kpis-calculo-e-campos.md) — definição e fórmula dos KPIs.
- [docs/participantes-crud.md](docs/participantes-crud.md) — CRUD de participantes (contrato STC-242).
- [docs/quorum-ao-vivo.md](docs/quorum-ao-vivo.md) — quórum ao vivo da pesquisa.
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — tokens e componentes de UI.
