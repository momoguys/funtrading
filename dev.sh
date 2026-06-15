#!/bin/bash
# 开发环境启动脚本 - 清除代理环境变量，避免请求被拦截

# 清除代理环境变量
unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY all_proxy

# 启动 Vite 开发服务器
cd "$(dirname "$0")"
npx vite --host 0.0.0.0 --port 5173
