#!/bin/bash
# 一键修复代理问题 - 让 localhost 绕过代理

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_PORT=5173
BACKEND_PORT=3001

echo "=== FunOshi 代理修复工具 ==="
echo ""

# 1. 设置当前终端的 no_proxy
export no_proxy="localhost,127.0.0.1,::1,.local"
export NO_PROXY="localhost,127.0.0.1,::1,.local"
echo "✓ 已设置 no_proxy 环境变量"

# 2. 测试本地访问
echo ""
echo "=== 测试本地访问 ==="
echo -n "前端 (localhost:$FRONTEND_PORT): "
if curl -s --max-time 3 "http://localhost:$FRONTEND_PORT/" > /dev/null 2>&1; then
  echo "✓ 正常"
else
  echo "✗ 失败（前端可能未启动）"
fi

echo -n "后端 (localhost:$BACKEND_PORT): "
if curl -s --max-time 3 "http://localhost:$BACKEND_PORT/api/auth/me" > /dev/null 2>&1; then
  echo "✓ 正常"
else
  echo "✗ 失败（后端可能未启动）"
fi

# 3. 提供浏览器配置建议
echo ""
echo "=== 浏览器配置 ==="
echo "请在浏览器中配置代理绕过规则："
echo "  绕过代理的地址: localhost, 127.0.0.1, ::1"
echo ""
echo "Chrome/Edge: 设置 → 系统 → 打开代理设置 → 绕过代理设置"
echo "Firefox: 设置 → 网络设置 → 手动代理配置 → 不使用代理"
echo ""
echo "或者：临时关闭代理软件（推荐）"
echo ""

# 4. 启动前端和后端（如果需要）
echo "=== 启动服务 ==="
echo "如需启动前端和后端，请新开终端执行："
echo "  终端 1: cd $SCRIPT_DIR && npm run server"
echo "  终端 2: cd $SCRIPT_DIR && npm run dev"
echo ""

# 5. 尝试自动打开浏览器
echo "=== 打开浏览器 ==="
open "http://localhost:$FRONTEND_PORT/" 2>/dev/null || echo "请手动打开 http://localhost:$FRONTEND_PORT/"

echo ""
echo "=== 完成 ==="
echo "如果仍然是白屏，请："
echo "  1. 按 F12 打开开发者工具，查看 Console 标签的错误信息"
echo "  2. 截图发给开发者"
