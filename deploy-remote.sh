#!/bin/bash
# 一键部署到远程服务器（使用 SSH 密钥认证）
# 使用方法: ./deploy-remote.sh [服务器IP] [用户名] [目标目录]
# 示例: ./deploy-remote.sh 8.213.222.70 root /opt/funoshi
set -e

# 获取脚本所在目录作为源目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$SCRIPT_DIR"

# 从环境变量或 .env 文件读取配置
ENV_FILE="${SCRIPT_DIR}/.env"
if [ -f "$ENV_FILE" ]; then
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs)
fi

SERVER_IP="${1:-${SERVER_IP:-8.213.222.70}}"
SERVER_USER="${2:-root}"
TARGET_DIR="${3:-${APP_DIR:-/opt/funoshi}}"
SSH_KEY="${SSH_KEY:-~/.ssh/id_rsa}"

echo "==> 检查 SSH 连接..."
if ! ssh -i "$SSH_KEY" -o ConnectTimeout=5 -o StrictHostKeyChecking=no "$SERVER_USER@$SERVER_IP" "echo OK" &>/dev/null; then
  echo "错误: 无法连接到服务器 $SERVER_USER@$SERVER_IP"
  echo "请确保:"
  echo "  1. SSH 密钥已配置（当前密钥: $SSH_KEY）"
  echo "  2. 服务器可访问"
  echo ""
  echo "如需配置 SSH 密钥，执行:"
  echo "  ssh-copy-id -i $SSH_KEY.pub $SERVER_USER@$SERVER_IP"
  exit 1
fi

echo "==> 同步文件到服务器 $SERVER_IP..."
rsync -avz \
  -e "ssh -i $SSH_KEY -o StrictHostKeyChecking=no" \
  --exclude node_modules \
  --exclude '*.db' \
  --exclude '*.bak' \
  --exclude '.git' \
  --exclude 'deploy-remote.sh' \
  --exclude '.env' \
  "$SOURCE_DIR/" \
  "$SERVER_USER@$SERVER_IP:$TARGET_DIR/"

echo ""
echo "==> 安装依赖并重启服务..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "$SERVER_USER@$SERVER_IP" << ENDSSH
cd $TARGET_DIR
npm install --production --no-audit --no-fund
systemctl restart funoshi
sleep 2
echo ""
echo "==> 服务状态:"
systemctl status funoshi --no-pager | head -15
ENDSSH

echo ""
echo "部署完成! http://$SERVER_IP:3001"
