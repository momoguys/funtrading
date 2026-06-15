#!/bin/bash
# FunOshi 数据库备份脚本
# 使用方法:
#   手动执行: ./backup-db.sh
#   定时执行: 0 2 * * * /opt/funoshi/backup-db.sh >> /opt/funoshi/logs/backup.log 2>&1

set -e

# 配置
APP_DIR="${APP_DIR:-/opt/funoshi}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
DATE=$(date +%Y%m%d_%H%M%S)
LOG_FILE="$APP_DIR/logs/backup.log"

# 确保目录存在
mkdir -p "$BACKUP_DIR"
mkdir -p "$APP_DIR/logs"

# 日志函数
log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

log "=== 开始数据库备份 ==="

# 查找数据库文件
DB_FILES=(
  "$APP_DIR/server/data.db"
  "$APP_DIR/server/ft.db"
  "$APP_DIR/server/funtrading.db"
  "$APP_DIR/server/items.db"
)

# 备份每个数据库文件
for db_file in "${DB_FILES[@]}"; do
  if [ -f "$db_file" ]; then
    db_name=$(basename "$db_file")
    backup_file="$BACKUP_DIR/${db_name}_${DATE}.db"
    
    log "备份: $db_file -> $backup_file"
    cp "$db_file" "$backup_file"
    
    # 压缩备份文件
    gzip "$backup_file"
    log "压缩完成: ${backup_file}.gz"
  else
    log "跳过（文件不存在）: $db_file"
  fi
done

# 清理旧备份
log "清理 $RETENTION_DAYS 天前的备份..."
find "$BACKUP_DIR" -name "*.db.gz" -mtime +$RETENTION_DAYS -delete || true
find "$BACKUP_DIR" -name "*.db" -mtime +$RETENTION_DAYS -delete || true

# 显示备份统计
BACKUP_COUNT=$(find "$BACKUP_DIR" -name "*.db.gz" | wc -l)
BACKUP_SIZE=$(du -sh "$BACKUP_DIR" 2>/dev/null | cut -f1 || echo "0")

log "备份完成! 当前备份数: $BACKUP_COUNT, 总大小: $BACKUP_SIZE"
log "=== 备份结束 ==="
log ""
