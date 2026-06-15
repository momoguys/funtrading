# HTTPS 配置指南

## 概述
当前 FunOshi 服务器运行在 HTTP 协议下，所有流量（包括密码、Token）都是明文传输。本指南介绍如何配置 HTTPS 加密传输。

## 前提条件
1. 一个域名（例如：funoshi.com）
2. 域名 DNS 解析已指向服务器 IP（8.213.222.70）
3. 服务器 root 权限

## 方案：Nginx + Let's Encrypt（免费证书）

### 步骤 1：安装 Nginx
```bash
# 在服务器上执行
sudo apt update
sudo apt install -y nginx
```

### 步骤 2：配置 Nginx 反向代理
创建 Nginx 配置文件：
```bash
sudo nano /etc/nginx/sites-available/funoshi
```

粘贴以下配置（替换 `yourdomain.com` 为你的域名）：
```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;
    
    # Let's Encrypt 验证路径
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    # 其他请求重定向到 HTTPS
    location / {
        return 301 https://$server_name$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;
    
    # SSL 证书路径（将在步骤 3 中生成）
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    
    # SSL 安全配置
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    
    # 反向代理到 Node.js 应用
    location / {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
    
    # WebSocket 支持
    location /ws {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用配置：
```bash
sudo ln -s /etc/nginx/sites-available/funoshi /etc/nginx/sites-enabled/
sudo nginx -t  # 测试配置
sudo systemctl reload nginx
```

### 步骤 3：安装 Certbot 并获取证书
```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 获取证书（替换 yourdomain.com 为你的域名）
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# 按照提示操作：
# - 输入邮箱（用于证书到期通知）
# - 同意服务条款（输入 Y）
# - 选择是否重定向 HTTP 到 HTTPS（推荐选择 2：Redirect）
```

### 步骤 4：自动续期
Let's Encrypt 证书有效期 90 天，Certbot 会自动配置续期定时任务。
```bash
# 测试自动续期
sudo certbot renew --dry-run

# 查看定时任务
sudo systemctl status certbot.timer
```

### 步骤 5：更新应用配置
1. 修改 `.env` 文件中的 `CORS_ORIGINS`：
```
CORS_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
```

2. 重启应用：
```bash
sudo systemctl restart funoshi
```

## 验证
访问 `https://yourdomain.com`，确认：
- 浏览器地址栏显示🔒锁图标
- 无安全警告

## 故障排查
- **证书获取失败**：检查域名 DNS 解析是否正确，防火墙是否开放 80/443 端口
- **Nginx 启动失败**：运行 `sudo nginx -t` 查看错误详情
- **WebSocket 连接失败**：检查 Nginx 配置中的 `/ws` 路径是否正确

## 参考资料
- [Let's Encrypt 官网](https://letsencrypt.org/)
- [Certbot 官方文档](https://certbot.eff.org/)
- [Nginx 官方文档](https://nginx.org/en/docs/)
