#!/bin/bash
set -e

# 从环境变量或 .env 文件读取配置
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"

# 加载 .env 文件（如果存在）
if [ -f "$ENV_FILE" ]; then
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs)
fi

APP_DIR="${APP_DIR:-/opt/funoshi}"
SERVER_IP="${SERVER_IP:-8.213.222.70}"

echo "=== Setting up port 80 for FunOshi ==="

# Check if port 80 is already in use
if ss -tlnp | grep -q ':80 '; then
  echo "Port 80 is already in use:"
  ss -tlnp | grep ':80 '
  echo "Please free port 80 first."
  exit 1
fi

echo "Port 80 is free."

# Update .env PORT
if grep -q '^PORT=' "$APP_DIR/.env"; then
  sed -i 's/^PORT=.*/PORT=80/' "$APP_DIR/.env"
else
  echo 'PORT=80' >> "$APP_DIR/.env"
fi

# Update systemd service if exists
SERVICE_FILE="/etc/systemd/system/funoshi.service"
if [ -f "$SERVICE_FILE" ]; then
  sed -i 's/Environment=PORT=3001/Environment=PORT=80/' "$SERVICE_FILE"
  systemctl daemon-reload
fi

# Kill old process and restart
pkill -f 'node server/index.js' 2>/dev/null || true
sleep 1

cd "$APP_DIR"
nohup node server/index.js > /var/log/funoshi.log 2>&1 &

sleep 2

# Verify
if ss -tlnp | grep -q ':80 '; then
  echo "=== SUCCESS: FunOshi is now running on port 80 ==="
  echo "Access: http://${SERVER_IP}"
  ss -tlnp | grep ':80'
else
  echo "=== FAILED: Port 80 not listening ==="
  tail -20 /var/log/funoshi.log
  exit 1
fi
