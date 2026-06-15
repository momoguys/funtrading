#!/bin/bash
echo "=== Stopping all old services ==="
systemctl stop funtrading 2>/dev/null
systemctl stop funoshi 2>/dev/null
pm2 kill 2>/dev/null
pkill -9 -f "node server" 2>/dev/null
sleep 2

echo "=== Current port 80 ==="
ss -tlnp | grep ':80 ' || echo "Port 80 is free"

echo "=== Starting FunOshi on port 80 ==="
cd /opt/funoshi
PORT=80 nohup /usr/bin/node server/index.js > /var/log/funoshi.log 2>&1 &
sleep 3

echo "=== Verify ==="
ss -tlnp | grep ':80 '
curl -s -o /dev/null -w "HTTP Status: %{http_code}\n" http://localhost:80
echo "Done! Access http://8.213.222.70"
