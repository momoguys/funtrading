#!/bin/bash
# 重启远程服务器上的 FunOshi 服务（使用 SSH 密钥认证）
# 使用方法: ./restart.sh [服务器IP] [用户名]
# 示例: ./restart.sh 8.213.222.70 root
set -e

SERVER_IP="${1:-8.213.222.70}"
SERVER_USER="${2:-root}"
SSH_KEY="${SSH_KEY:-~/.ssh/id_rsa}"

echo "==> 重启服务器上的 FunOshi 服务..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=no "$SERVER_USER@$SERVER_IP" "cd /opt/funoshi && npm install --omit=dev --no-audit --no-fund && pkill -f 'node server/index.js' || true; sleep 1; cd /opt/funoshi && nohup node server/index.js > /var/log/funoshi.log 2>&1 & sleep 2 && echo '=== 新进程 ===' && ps aux | grep 'node server' | grep -v grep" 2>&1

echo ""
echo "重启完成! 服务应在 http://$SERVER_IP:3001 运行"
