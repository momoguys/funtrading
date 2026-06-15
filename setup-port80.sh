#!/bin/bash
set -e

echo "=== Setting up port 80 for FunOshi ==="

# Check if port 80 is already in use
if ss -tlnp | grep -q ':80 '; then
  echo "Port 80 is already in use:"
  ss -tlnp | grep ':80 '
  echo "Please free port 80 first."
  exit 1
fi

echo "Port 80 is free."

# Update .env PORT
if grep -q '^PORT=' /opt/funoshi/.env; then
  sed -i 's/^PORT=.*/PORT=80/' /opt/funoshi/.env
else
  echo 'PORT=80' >> /opt/funoshi/.env
fi

# Update systemd service if exists
SERVICE_FILE="/etc/systemd/system/funoshi.service"
if [ -f "$SERVICE_FILE" ]; then
  sed -i 's/Environment=PORT=3001/Environment=PORT=80/' "$SERVICE_FILE"
  systemctl daemon-reload
fi

# Kill old process and restart
pkill -f 'node server/index.js' 2>/dev/null || true
sleep 1

cd /opt/funoshi
nohup node server/index.js > /var/log/funoshi.log 2>&1 &

sleep 2

# Verify
if ss -tlnp | grep -q ':80 '; then
  echo "=== SUCCESS: FunOshi is now running on port 80 ==="
  echo "Access: http://8.213.222.70"
  ss -tlnp | grep ':80'
else
  echo "=== FAILED: Port 80 not listening ==="
  tail -20 /var/log/funoshi.log
  exit 1
fi
