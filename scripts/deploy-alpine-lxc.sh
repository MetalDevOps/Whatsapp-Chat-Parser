#!/bin/sh

set -eu

SERVICE_NAME="whatsapp-chat-parser"
DEFAULT_PORT=3001
APP_USER="${APP_USER:-whatsapp}"
APP_GROUP="${APP_GROUP:-whatsapp}"

log() {
  printf '[deploy] %s\n' "$1"
}

fail() {
  printf '[deploy] erro: %s\n' "$1" >&2
  exit 1
}

if [ "$(id -u)" -ne 0 ]; then
  fail "execute como root (ex.: sudo ./scripts/deploy-alpine-lxc.sh)"
fi

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
CLIENT_DIR="$REPO_DIR/client"
SERVER_DIR="$REPO_DIR/server"
CONF_FILE="/etc/conf.d/$SERVICE_NAME"
INIT_FILE="/etc/init.d/$SERVICE_NAME"
PORT_VALUE="${PORT:-$DEFAULT_PORT}"

if [ ! -f "$CLIENT_DIR/package.json" ] || [ ! -f "$SERVER_DIR/package.json" ]; then
  fail "execute o script na estrutura original do repositório"
fi

log "Instalando dependências do sistema"
apk add --no-cache nodejs npm python3 make g++ >/dev/null

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  fail "Node.js >= 20 é obrigatório. Versão atual: $(node -v)"
fi

if ! grep -q "^${APP_GROUP}:" /etc/group 2>/dev/null; then
  log "Criando grupo ${APP_GROUP}"
  addgroup -S "$APP_GROUP"
fi

if ! id -u "$APP_USER" >/dev/null 2>&1; then
  log "Criando usuário ${APP_USER}"
  adduser -S -D -H -s /sbin/nologin -G "$APP_GROUP" "$APP_USER"
fi

log "Instalando dependências e buildando client"
cd "$CLIENT_DIR"
npm ci
npm run build

log "Instalando dependências e buildando server"
cd "$SERVER_DIR"
npm ci
npm run build
npm prune --omit=dev

log "Preparando diretórios de runtime"
mkdir -p "$SERVER_DIR/data"
chown -R "$APP_USER:$APP_GROUP" "$SERVER_DIR/data"

log "Escrevendo configuração do serviço em $CONF_FILE"
cat > "$CONF_FILE" <<EOF
APP_DIR="$SERVER_DIR"
APP_USER="$APP_USER"
APP_GROUP="$APP_GROUP"
PORT="$PORT_VALUE"
NODE_ENV="production"
EOF

log "Criando serviço OpenRC em $INIT_FILE"
cat > "$INIT_FILE" <<'EOF'
#!/sbin/openrc-run

name="whatsapp-chat-parser"
description="WhatsApp Chat Parser (API + frontend)"

: "${APP_DIR:=/opt/whatsapp-chat-parser/server}"
: "${APP_USER:=whatsapp}"
: "${APP_GROUP:=whatsapp}"
: "${PORT:=3001}"
: "${NODE_ENV:=production}"

pidfile="/run/${RC_SVCNAME}.pid"
command="/usr/bin/env"
command_args="NODE_ENV=${NODE_ENV} PORT=${PORT} /usr/bin/node ${APP_DIR}/dist/index.js"
command_user="${APP_USER}:${APP_GROUP}"
directory="${APP_DIR}"
command_background=true
output_log="/var/log/${RC_SVCNAME}.log"
error_log="/var/log/${RC_SVCNAME}.err"

depend() {
  need net
}

start_pre() {
  checkpath --directory --mode 0775 --owner "${APP_USER}:${APP_GROUP}" "${APP_DIR}/data"
  checkpath --file --mode 0644 --owner "${APP_USER}:${APP_GROUP}" "${output_log}"
  checkpath --file --mode 0644 --owner "${APP_USER}:${APP_GROUP}" "${error_log}"
}
EOF

chmod +x "$INIT_FILE"

if ! rc-update show default | grep -q "$SERVICE_NAME"; then
  log "Adicionando serviço no boot padrão"
  rc-update add "$SERVICE_NAME" default >/dev/null
fi

log "Reiniciando serviço"
rc-service "$SERVICE_NAME" restart
rc-service "$SERVICE_NAME" status

log "Deploy concluído"
printf '\nAplicação em produção no serviço OpenRC "%s".\n' "$SERVICE_NAME"
printf 'Porta: %s\n' "$PORT_VALUE"
printf 'Status: rc-service %s status\n' "$SERVICE_NAME"
printf 'Logs: tail -f /var/log/%s.log /var/log/%s.err\n' "$SERVICE_NAME" "$SERVICE_NAME"
