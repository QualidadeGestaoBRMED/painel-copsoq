## Projeto base Next.js

### Como rodar

```bash
npm install
npm run dev
```

Abra `http://localhost:3000` no navegador.

### Login Google (sem banco)

Este projeto usa `next-auth` com sessão JWT (sem adapter de banco) e login Google.

Configure no `.env`:

```bash
AUTH_SECRET=gere_um_secret_forte
AUTH_GOOGLE_ID=seu_google_client_id
AUTH_GOOGLE_SECRET=seu_google_client_secret
```

Compatibilidade (`next-auth` v4): você também pode usar `NEXTAUTH_SECRET` no lugar de `AUTH_SECRET`.

O acesso é permitido apenas para contas com domínio `@grupobrmed.com.br`.

### Atualização agendada

O snapshot do dashboard é atualizado pelo GitHub Actions em `.github/workflows/sync-dashboard.yml`, a cada 10 minutos, chamando:

```bash
GET /api/cron/sync-dashboard
Authorization: Bearer $CRON_SECRET
```

Configure estes secrets no repositório do GitHub:

- `DASHBOARD_CRON_URL`: URL pública da aplicação, sem barra no fim.
- `CRON_SECRET`: mesmo valor configurado no deploy da aplicação.
