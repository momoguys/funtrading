# 部署说明

## 方式一：使用 expect 脚本（推荐）

```bash
# 安装 expect（如果还没有）
brew install expect  # macOS
# 或
sudo apt-get install expect  # Linux

# 运行部署脚本
chmod +x deploy-expect.sh
./deploy-expect.sh
```

## 方式二：手动部署

### 1. 连接到服务器
```bash
ssh root@8.213.222.70
# 输入密码: @Asdf1234
```

### 2. 在服务器上创建目录
```bash
mkdir -p /opt/funoshi
cd /opt/funoshi
```

### 3. 从本地上传文件（在本地终端执行）
```bash
rsync -avz --exclude node_modules --exclude '*.db' --exclude '*.bak' --exclude '.git' --exclude '.env' --exclude 'dist' /Users/1z/Downloads/scdarymkt3/ root@8.213.222.70:/opt/funoshi/
```

### 4. 在服务器上安装依赖和构建
```bash
cd /opt/funoshi
npm install
npm run build
npm install --production --no-audit --no-fund
mkdir -p public/uploads ssl
```

### 5. 启动服务
```bash
cd /opt/funoshi
npm start
```

## 访问地址
http://8.213.222.70:3001

## 后台运行（推荐）
```bash
# 使用 PM2
npm install -g pm2
pm2 start server/index.js --name funoshi
pm2 save
pm2 startup

# 或使用 nohup
nohup npm start > app.log 2>&1 &
```