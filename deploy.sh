#!/bin/bash
# FunOshi 部署脚本 - 在阿里云服务器上执行
set -e

# 从环境变量或 .env 文件读取配置
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env"

# 加载 .env 文件（如果存在）
if [ -f "$ENV_FILE" ]; then
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs)
fi

APP_DIR="${APP_DIR:-/opt/funoshi}"
PORT="${PORT:-3001}"

# ── 环境变量（首次部署时自动生成，已存在的不会被覆盖） ──
ENV_FILE="$APP_DIR/.env"
mkdir -p "$APP_DIR"

if [ ! -f "$ENV_FILE" ]; then
  echo "==> 生成环境变量文件 $ENV_FILE"
  JWT_SECRET=$(openssl rand -hex 32)
  ADMIN_USERNAME="${ADMIN_USERNAME:-}"
  ADMIN_PASSWORD_PLAIN="${ADMIN_PASSWORD_PLAIN:-}"
  if [ -z "$ADMIN_USERNAME" ] || [ -z "$ADMIN_PASSWORD_PLAIN" ]; then
    echo "ERROR: ADMIN_USERNAME and ADMIN_PASSWORD_PLAIN environment variables must be set."
    echo "Usage: ADMIN_USERNAME=admin ADMIN_PASSWORD_PLAIN=yourpass bash deploy.sh"
    exit 1
  fi
  # 使用 node 生成 bcrypt hash
  ADMIN_PASSWORD_HASH=$(node -e "
    const bcrypt = require('bcryptjs');
    console.log(bcrypt.hashSync('$ADMIN_PASSWORD_PLAIN', 12));
  " 2>/dev/null || echo '')
  cat > "$ENV_FILE" <<EOF
JWT_SECRET=$JWT_SECRET
ADMIN_USERNAME=$ADMIN_USERNAME
ADMIN_PASSWORD=$ADMIN_PASSWORD_HASH
CORS_ORIGINS=https://yourdomain.com
EOF
  echo "  已生成随机 JWT_SECRET 和默认管理员密码"
  echo "  请修改 $ENV_FILE 中的 CORS_ORIGINS 和 ADMIN_PASSWORD"
else
  echo "==> 环境变量文件已存在，跳过生成 ($ENV_FILE)"
fi

echo "==> 1. 安装 Node.js (如已安装跳过)"
if ! command -v node &>/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "Node $(node -v), npm $(npm -v)"

echo "==> 2. 创建应用目录"
sudo mkdir -p $APP_DIR
sudo chown -R $USER:$USER $APP_DIR
mkdir -p "$APP_DIR/public/uploads"

echo "==> 3. 复制项目文件到 $APP_DIR"
# 你需要先通过 scp 或 rsync 把整个项目上传到服务器，例如:
# rsync -avz --exclude node_modules ./ user@server_ip:/opt/funoshi/
# 或者直接在这个目录下解压 tar 包

echo "==> 4. 安装依赖"
cd $APP_DIR
npm install --production

echo "==> 5. 构建前端（生成 dist/）"
echo "    注意：如果服务器内存较小 (< 1GB)，构建可能失败。"
echo "    建议在本地构建后再上传 dist/ 目录。"
if [ -f "$APP_DIR/package.json" ] && grep -q '"build"' "$APP_DIR/package.json"; then
  # Vite build 需要 devDependencies，先安装完整依赖
  npm install --include=dev 2>/dev/null || npm install
  npm run build || echo "    ⚠️  构建失败，请确保本地已构建 dist/ 并上传"
else
  echo "    ⚠️  未检测到 build 脚本，跳过构建"
fi

echo "==> 6. 配置防火墙（如未开放 $PORT 端口）"
if command -v ufw &>/dev/null; then
  sudo ufw allow $PORT/tcp 2>/dev/null || echo "    ufw 未启用或已配置"
fi

echo "==> 7. 配置 systemd 服务"
# 读取环境变量文件
source "$ENV_FILE" 2>/dev/null || true
sudo tee /etc/systemd/system/funoshi.service > /dev/null <<EOF
[Unit]
Description=FunOshi App
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=5
Environment=PORT=$PORT
Environment=NODE_ENV=production
Environment=JWT_SECRET=$JWT_SECRET
Environment=ADMIN_USERNAME=$ADMIN_USERNAME
Environment=ADMIN_PASSWORD=$ADMIN_PASSWORD
Environment=CORS_ORIGINS=$CORS_ORIGINS

[Install]
WantedBy=multi-user.target
EOF

echo "==> 8. 启动服务"
sudo systemctl daemon-reload
sudo systemctl enable funoshi
sudo systemctl restart funoshi

echo "==> 9. 检查状态"
sleep 2
sudo systemctl status funoshi --no-pager || true

echo ""
echo "============================================"
echo "  部署完成! 访问 http://服务器IP:$PORT"
echo "============================================"
echo ""
echo "⚠️  重要：请编辑 $ENV_FILE 修改默认配置:"
echo "    ADMIN_PASSWORD — 使用更安全的密码（当前为默认值）"
echo "    CORS_ORIGINS   — 改为你的域名（如 https://www.yourdomain.com）"
echo "    修改后执行: sudo systemctl restart funoshi"
echo ""
echo "常用命令:"
echo "  查看日志: sudo journalctl -u funoshi -f"
echo "  重启服务: sudo systemctl restart funoshi"
echo "  停止服务: sudo systemctl stop funoshi"
