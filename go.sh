#!/bin/bash
# 服务器启动脚本 - 在服务器上执行
# 使用方式: bash go.sh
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

echo "=== Stopping all old services ==="
systemctl stop funtrading 2>/dev/null
systemctl stop funoshi 2>/dev/null
pm2 kill 2>/dev/null
pkill -9 -f "node server" 2>/dev/null
sleep 2

echo "=== Current port 80 ==="
ss -tlnp | grep ':80 ' || echo "Port 80 is free"

echo "=== Starting FunOshi on port 80 ==="
cd "$APP_DIR"
PORT=80 nohup /usr/bin/node server/index.js > /var/log/funoshi.log 2>&1 &
sleep 3

echo "=== Verify ==="
ss -tlnp | grep ':80 '
curl -s -o /dev/null -w "HTTP Status: %{http_code}\n" http://localhost:80
echo "Done! Access http://${SERVER_IP}"
