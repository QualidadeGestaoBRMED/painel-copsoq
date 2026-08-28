# CONTEXT.md — Painel NR-01 (Grupo BRMed)

Visão geral e mapa do projeto para acelerar onboarding de devs e agentes.

## 1. Propósito

Painel analítico de monitoramento das demandas **NR-01 (Riscos Psicossociais)** do Grupo BRMed. É uma camada de leitura sobre o processo operacional **BRH-Q&G-PO-008 (Pipe Roadmap NR-01)** mantido no Pipefy — o painel **não executa automações**, apenas:

- Lê cards e fases dos pipes Pipefy.
- Aplica heurísticas para classificar etapas operacionais e status (saudável/travado, gargalos).
- Estima tempos (lead time, aging, ciclos de elaboração) em dias úteis.
- Consolida KPIs gerenciais e SLAs por tipo de demanda (AEP, AET, RDT, MAPEAMENTO PSIC., PGR, OUTROS).
- Rastreia pesquisas COPSOQ (quórum, fase, laudos em elaboração).
- Expõe um **assistente IA** (OpenAI) que responde perguntas sobre o snapshot do painel.

## 2. Stack

- **Next.js 16.2** (App Router) + **React 19** + **TypeScript**.
- **TailwindCSS 3.4** + Radix UI + `lucide-react` + `recharts`.
- **next-auth v5 (beta)** com provider **Google**, sessão JWT, sem adapter de banco. Acesso restrito ao domínio `@grupobrmed.com.br` ([auth.ts](auth.ts)).
- **Postgres (Neon)** via `pg` para armazenar o snapshot do dashboard (cache persistido).
- **OpenAI** (`openai` SDK) para a rota de chat do painel.
- **GitHub Actions** como agendador externo do cron de sincronização.

## 3. Estrutura de pastas (`src/`)

```
src/
├── app/                          # App Router (rotas, páginas e APIs)
│   ├── page.tsx                  # Redireciona para /dashboard ou /login
│   ├── login/page.tsx            # Tela de login Google
│   ├── dashboard/page.tsx        # Página principal (server) → client component
│   ├── dashboard-page-client.tsx # UI completa do painel
│   ├── auth-actions.ts           # Server actions de auth
│   └── api/
│       ├── auth/[...nextauth]/   # Handlers next-auth
│       ├── pipefy/               # Proxy/consultas ao Pipefy (uso ad hoc)
│       ├── dashboard-cache/      # Leitura do snapshot e refresh-lock
│       ├── chat-dashboard/       # Assistente IA (OpenAI) sobre o snapshot
│       └── cron/sync-dashboard/  # Endpoint chamado pelo GitHub Actions
│
├── core/                         # Regras de negócio (sem JSX)
│   ├── use-cases/                # Orquestradores (ex.: sync-dashboard.use-case.ts)
│   ├── repositories/             # Acesso ao Pipefy (GraphQL)
│   ├── services/                 # Lógica de domínio: métricas, snapshot, chat tools, etc.
│   │   └── row-builder/          # Extração e auditoria de campos por card
│   ├── constants/                # IDs de pipe/fase, definições de KPI, audit
│   ├── utils/                    # normalize, dates, booleans, field helpers
│   └── hooks/                    # Hooks React (use-dashboard-cache, use-filter-options)
│
├── components/
│   ├── dashboard/                # KPIs, filtros, tabela, modal de detalhes, header
│   ├── chat/                     # Sheet do assistente IA
│   ├── auth/                     # Botão de logout
│   └── ui/                       # Primitivos (button, card, badge, chart, etc.)
│
├── data/                         # Camada de persistência
│   ├── dashboard-cache.data.ts   # Pool Postgres + read/write do snapshot
│   └── pipefy.data.ts            # Cliente Pipefy
│
├── lib/                          # Utilitários transversais (rate-limit, api-route, utils)
└── types/dashboard.ts            # Tipos centrais do domínio (DashboardRow, snapshots, etc.)
```

Outras pastas relevantes:
- [docs/](docs/) — regras de negócio, fluxo Pipefy, definições de KPI.
- [scripts/](scripts/) — utilitários CLI (limpeza de snapshot, geração ad hoc).
- [.github/workflows/sync-dashboard.yml](.github/workflows/sync-dashboard.yml) — cron externo.

## 4. Fluxo de dados

1. **GitHub Actions** dispara `GET /api/cron/sync-dashboard` a cada 10 minutos (cron `7,17,27,37,47,57 * * * *`), autenticado com `Authorization: Bearer $CRON_SECRET`.
2. A rota lê o snapshot anterior do Postgres ([src/data/dashboard-cache.data.ts](src/data/dashboard-cache.data.ts)) e chama [`syncDashboardUseCase`](src/core/use-cases/sync-dashboard.use-case.ts).
3. O use-case orquestra:
   - busca cards do Pipe SST (NR-01) e do Pipe COPSOQ via [`pipefy.repository`](src/core/repositories/pipefy.repository.ts);
   - reconstrói o grafo de casos NR-01 ([`nr1-case-graph.service`](src/core/services/nr1-case-graph.service.ts));
   - monta cada `DashboardRow` ([`pipefy-row.service`](src/core/services/pipefy-row.service.ts));
   - calcula métricas/KPIs e snapshot de pesquisas COPSOQ.
4. O snapshot resultante (rows + totals + pesquisaSnapshot + syncState para sync incremental) é gravado no Postgres.
5. O cliente do dashboard lê via `GET /api/dashboard-cache` (hook [`use-dashboard-cache`](src/core/hooks/use-dashboard-cache.ts)) e renderiza em [dashboard-page-client.tsx](src/app/dashboard-page-client.tsx). O snapshot é grande (~5 MB de JSON), então: navegar para outra rota do painel e voltar reusa a fotografia guardada em memória no módulo, conferindo antes só o carimbo via `GET /api/dashboard-cache?meta=1`; e `ensureSchema` é memoizado por processo, em vez de repetir sete DDLs a cada leitura.
6. O usuário pode abrir o **chat** (`/api/chat-dashboard`), que classifica a pergunta (router fast/deep), chama tools sobre o snapshot compactado e responde via OpenAI.

### Sync incremental

`syncDashboardUseCase` recebe o `previousSyncState` (mapas `cardUpdatedAtById`, `detailsById`, `copsoqHistoryById`) e refaz apenas o necessário. Forçar full sync: `GET /api/cron/sync-dashboard?full=1`.

## 5. Tipos centrais

Definidos em [src/types/dashboard.ts](src/types/dashboard.ts):

- `DashboardRow` — linha agregada por demanda NR-01 (empresa, tier, squad, fases, tempos, milestones, áreas).
- `PesquisaSnapshotPayload` / `PesquisaSnapshotItem` — visão consolidada das pesquisas COPSOQ.
- `DashboardSyncState` — estado usado para sync incremental.
- `Nr1FlowTree` / `Nr1FlowDemand` / `Nr1FlowStage` — árvore de fluxo por demanda.
- `OperationalStatus`, `Nr1Milestones`, `AuditData` — semáforos, marcos e auditoria de tempos.

## 6. Variáveis de ambiente

Ver [.env.example](.env.example) para a lista completa.

| Variável | Uso |
|---|---|
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | Segredo do next-auth |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | OAuth Google (login restrito a `@grupobrmed.com.br`) |
| `AUTH_DEBUG` | Liga logs do next-auth |
| `NEXTAUTH_URL` | URL pública (produção) |
| `PIPEFY_TOKEN` | Token API Pipefy |
| `DATABASE_URL` (ou `POSTGRES_URL`) | Postgres do snapshot (Neon) |
| `CRON_SECRET` | Bearer do endpoint `/api/cron/sync-dashboard` |
| `OPENAI_API_KEY` | Chave da OpenAI usada pelo chat |
| `OPENAI_CHAT_MODEL_FAST` / `_DEEP` / `OPENAI_CHAT_MODEL` | Override de modelos (router automático) |
| `OPENAI_REDACT_PII` | Se `true`, redige nomes de gestor/responsável no snapshot enviado à LLM |

GitHub Actions exige também os secrets `DASHBOARD_CRON_URL` (URL pública da app, sem `/` no final) e `CRON_SECRET`.

## 7. Comandos

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
npm run start
npm run lint
```

Scripts ad hoc em [scripts/](scripts/) (Node puro) — ver cada arquivo para uso.

## 8. Autenticação

- Provider: Google OAuth (next-auth v5 beta, JWT, sem adapter).
- Filtro: callback `signIn` aceita apenas `email.endsWith("@grupobrmed.com.br")` ([auth.ts:44-48](auth.ts#L44-L48)).
- `middleware.ts` na raiz protege rotas.
- Rotas API (exceto o cron) usam `withAuthenticatedRoute` ([src/lib/api-route.ts](src/lib/api-route.ts)).
- A rota cron usa apenas `CRON_SECRET` (Bearer).

## 9. Convenções

- Idioma do código/UI/docs: **PT-BR**.
- `core/` é puro TypeScript (sem JSX, sem imports de Next): negócio reutilizável.
- `data/` encapsula IO (Postgres, Pipefy) com `"server-only"`.
- Tipos de domínio centralizados em [src/types/dashboard.ts](src/types/dashboard.ts).
- Tempos são calculados em **dias úteis** (seg-sex, feriados não tratados).
- Snapshot enviado à LLM é compactado e (opcionalmente) com PII redigida — ver [snapshot-redactor.service.ts](src/core/services/snapshot-redactor.service.ts) e [dashboard-snapshot-compactor.service.ts](src/core/services/dashboard-snapshot-compactor.service.ts).

## 10. Documentação adicional

- [docs/regras-de-negocio.md](docs/regras-de-negocio.md) — regras de negócio detalhadas do NR-01.
- [docs/brh-qg-po-008-fluxo-pipefy.md](docs/brh-qg-po-008-fluxo-pipefy.md) — fluxo Pipefy oficial.
- [docs/kpis-calculo-e-campos.md](docs/kpis-calculo-e-campos.md) — definição e fórmula dos KPIs.
- [docs/participantes-crud.md](docs/participantes-crud.md) — CRUD de participantes da pesquisa COPSOQ (contrato STC-242).
- [README.md](README.md) — passos rápidos para rodar e configurar o cron.
