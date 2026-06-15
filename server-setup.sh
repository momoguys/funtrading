#!/bin/bash
# 在服务器上执行的初始化脚本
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

cd "$APP_DIR"

# 加载环境变量
export $(grep -v '^#' .env | xargs)

# 安装依赖
npm install --omit=dev --no-audit --no-fund

# 创建 systemd 服务
tee /etc/systemd/system/funoshi.service > /dev/null <<EOF
[Unit]
Description=FunOshi App
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=${APP_DIR}
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=5
Environment=PORT=3001
Environment=NODE_ENV=production
Environment=JWT_SECRET=${JWT_SECRET}
Environment=ADMIN_USERNAME=${ADMIN_USERNAME}
Environment=ADMIN_PASSWORD=${ADMIN_PASSWORD}
Environment=CORS_ORIGINS=${CORS_ORIGINS}

[Install]
WantedBy=multi-user.target
EOF

echo "==> systemd 服务已创建"

# 启动服务
systemctl daemon-reload
systemctl enable funoshi
systemctl restart funoshi

sleep 2

echo ""
echo "==> 服务状态:"
systemctl status funoshi --no-pager | head -15

echo ""
echo "============================================"
echo "  部署完成! http://${SERVER_IP}:3001"
echo "============================================"
