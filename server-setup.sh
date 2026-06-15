#!/bin/bash
# 在服务器上执行的初始化脚本
set -e

cd /opt/funoshi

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
WorkingDirectory=/opt/funoshi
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
echo "  部署完成! http://8.213.222.70:3001"
echo "============================================"
