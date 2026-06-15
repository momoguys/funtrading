import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

// 从环境变量读取后端地址，默认 http://localhost:3001
const apiTarget = process.env.VITE_API_TARGET || 'http://localhost:3001';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin.html'),
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        // 绕过系统代理，直接连接到目标服务器
        configure: (proxy, _options) => {
          proxy.on('proxyReq', (_proxyReq, req, _res) => {
            // 确保代理请求不走系统代理
            req.httpModule = require('http');
          });
        },
      },
      // '/uploads' 由 public 目录直接提供，不走代理
    },
  },
});
