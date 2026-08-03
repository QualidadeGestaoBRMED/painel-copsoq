#!/usr/bin/env bash
#
# Roda o sync do dashboard localmente, disparando o mesmo endpoint que o cron.
#
# ⚠️  ESCREVE NO NEON DE PRODUÇÃO. Não existe banco de teste separado: o único
#     DATABASE_URL do .env aponta pro Neon que a app no ar lê. Ao terminar, o
#     painel em produção já mostra os dados novos. Sobrescreve o snapshot atual
#     (sem desfazer) — faça backup no Neon antes se quiser rede.
#
# Uso:
#   ./scripts/sync-local.sh           # sync incremental (o do dia a dia)
#   ./scripts/sync-local.sh --full    # sync completo (varre ARQUIVO + rescan COPSOQ)
#   ./scripts/sync-local.sh --build   # força `npm run build` antes de subir
#
set -euo pipefail

PORT="${SYNC_PORT:-3100}"
QUERY=""
BUILD=0
for arg in "$@"; do
  case "$arg" in
    --full)  QUERY="?full=1" ;;
    --build) BUILD=1 ;;
    *) echo "Argumento desconhecido: $arg (use --full ou --build)"; exit 1 ;;
  esac
done

# Sempre roda a partir da raiz do projeto, não importa de onde foi chamado.
cd "$(dirname "$0")/.."

# --- Secret ---------------------------------------------------------------
if [ ! -f .env ]; then echo "Erro: .env não encontrado na raiz do projeto."; exit 1; fi
SECRET=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '"')
if [ -z "$SECRET" ]; then echo "Erro: CRON_SECRET vazio ou ausente no .env."; exit 1; fi

# --- Build (só se faltar o .next ou se pedido) ----------------------------
if [ "$BUILD" -eq 1 ] || [ ! -f .next/BUILD_ID ]; then
  echo "▶ Buildando a app..."
  npm run build
fi

# --- Porta ocupada? derruba o servidor anterior ---------------------------
if ss -ltn 2>/dev/null | grep -q ":$PORT "; then
  echo "▶ Porta $PORT ocupada — encerrando o processo anterior..."
  PID=$(ss -ltnp 2>/dev/null | grep ":$PORT " | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2 || true)
  [ -n "${PID:-}" ] && kill -9 "$PID" 2>/dev/null || true
  sleep 2
fi

# --- Sobe o servidor em background ----------------------------------------
echo "▶ Subindo a app na porta $PORT..."
LOG=$(mktemp)
npx next start -p "$PORT" > "$LOG" 2>&1 &
SERVER_PID=$!

# Garante que o servidor é encerrado ao sair (fim normal, Ctrl+C ou erro).
cleanup() { kill "$SERVER_PID" 2>/dev/null || true; }
trap cleanup EXIT

# --- Espera ficar pronto --------------------------------------------------
printf "▶ Aguardando o servidor"
for _ in $(seq 1 30); do
  if grep -q "Ready" "$LOG" 2>/dev/null; then printf " ✓\n"; break; fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    printf "\nErro: o servidor não subiu. Log:\n"; cat "$LOG"; exit 1
  fi
  printf "."; sleep 1
done

# --- Dispara o sync -------------------------------------------------------
MODE="incremental"; [ -n "$QUERY" ] && MODE="COMPLETO"
echo "▶ Disparando sync ($MODE) — grava no Neon de PRODUÇÃO. Leva ~11 min, aguarde..."
curl -s --max-time 1800 \
  -H "Authorization: Bearer $SECRET" \
  "http://localhost:$PORT/api/cron/sync-dashboard$QUERY"
echo ""
echo "▶ Concluído. O painel no ar já reflete os dados novos."
