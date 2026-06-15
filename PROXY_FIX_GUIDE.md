# 代理配置修复指南

## 问题描述
系统配置了 HTTP 代理（127.0.0.1:10887），导致浏览器访问 localhost 时被代理拦截，出现白屏或 Privoxy 错误。

## 解决方案

### 方案 1：配置代理绕过本地地址（推荐）

#### 1.1 终端环境（已修复）
`.zshrc` 已添加以下配置：
```bash
export no_proxy="localhost,127.0.0.1,::1,.local"
export NO_PROXY="localhost,127.0.0.1,::1,.local"
```

**生效方式**：
```bash
source ~/.zshrc
# 或重新打开终端
```

#### 1.2 浏览器配置

**Chrome / Edge**：
1. 打开设置 → 系统 → 打开您计算机的代理设置
2. 在 macOS 代理设置中，勾选"绕过代理设置"并添加：
   ```
   localhost, 127.0.0.1, ::1, *.local
   ```
3. 或者直接使用扩展程序（如 SwitchyOmega）配置规则

**Firefox**：
1. 设置 → 网络设置 → 手动代理配置
2. 在"不使用代理"框中输入：
   ```
   localhost, 127.0.0.1, ::1, *.local
   ```

### 方案 2：临时关闭代理

如果代理软件支持，可以临时关闭系统代理：
- 打开代理软件（Clash / Shadowsocks / V2Ray 等）
- 点击"关闭系统代理"或"直连模式"

### 方案 3：修改代理软件配置

在代理软件的配置文件中添加绕过规则：
```yaml
# Clash 示例
rules:
  - DOMAIN-SUFFIX,local,DIRECT
  - IP-CIDR,127.0.0.0/8,DIRECT
  - IP-CIDR,::1/128,DIRECT
  # ... 其他规则
```

## 验证修复

### 终端验证
```bash
# 1. 重新加载配置
source ~/.zshrc

# 2. 测试本地访问（不应再出现 Privoxy 错误）
curl http://localhost:5173/ | head -5
curl http://localhost:3001/api/auth/me | head -5

# 3. 检查 no_proxy 变量
echo $no_proxy
```

### 浏览器验证
1. 打开浏览器访问 `http://localhost:5173/`
2. 应正常显示 FunOshi 页面（不再是白屏或代理错误）
3. F12 打开开发者工具，Console 应无错误

## 如果仍然白屏

### 检查前端错误
1. 浏览器按 F12 打开开发者工具
2. 切换到 Console 标签
3. 刷新页面，查看是否有红色错误信息
4. 如果有错误，截图或复制错误信息

### 检查后端日志
```bash
# 查看后端日志
tail -f /Users/1z/Downloads/scdarymkt/server.log

# 或者重启后端查看启动日志
cd /Users/1z/Downloads/scdarymkt
pkill -f "node server/index.js"
node server/index.js
```

### 常见问题

**Q: 浏览器仍然显示代理错误**
A: 可能是浏览器缓存了代理设置，尝试：
- 清除浏览器缓存
- 重启浏览器
- 检查是否有代理扩展程序（如 SwitchyOmega）覆盖了系统设置

**Q: 终端 curl 仍然走代理**
A: 确保已执行 `source ~/.zshrc`，或检查是否有 `~/.curlrc` 文件覆盖了配置

**Q: 代理软件自动修改环境变量**
A: 某些代理软件（如 ClashX）会在启动时自动设置 `http_proxy`。解决方法：
- 在代理软件中关闭"自动设置系统代理"
- 或配置代理软件的规则，让 localhost 直连

## 联系支持
如果以上方法都无法解决问题，请提供：
1. 浏览器 Console 的完整错误信息（截图）
2. 后端启动日志（`node server/index.js` 的输出）
3. 代理软件名称和版本
