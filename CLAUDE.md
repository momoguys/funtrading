# FunOshi 开发规则（长期记忆）

## 部署规则 ⚠️
- **默认只在本地开发环境工作**（`http://localhost:3001`）
- **不要主动同步到远程服务器**（8.213.222.70:3001）
- **仅当用户明确说"正式环境部署"或类似指令时**，才执行：
  1. `rsync` 同步代码到 `/opt/funoshi/`
  2. SSH 重启远程 node 服务

## 本地工作流
```
改 src/**  →  npm run build  →  pkill -9 -f "node server"  →  nohup node server/index.js > /tmp/funoshi_local.log 2>&1 < /dev/null & disown
                                              ↓
                                      浏览器 http://localhost:3001
```

## 本地环境
- **URL**: `http://localhost:3001`
- **PID 文件位置**: 临时，重启后会变（用 `lsof -ti :3001` 查）
- **日志**: `/tmp/funoshi_local.log`
- **数据库**: `server/data.db`（本地副本）
- **uploads**: `dist/uploads/`
- **build 输出**: `dist/`

## 技术栈
- 前端: React 18 + Vite 8 + fabric.js 7 + 原生 CSS
- 后端: Node.js + Express 4 + sql.js (SQLite WASM)
- 鉴权: JWT + cookie + CSRF token
- 安全: helmet 8 + 自定义 CSP（无 upgrade-insecure-requests）+ bcryptjs + multer + sharp
