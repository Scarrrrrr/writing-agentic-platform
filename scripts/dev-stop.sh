#!/usr/bin/env bash
#
# 停止本地开发环境的前端与后端。
#   默认保留数据库 / Redis 容器（数据不丢）。
#   加 --all 同时停止 Docker 容器。
#
# 用法：  ./scripts/dev-stop.sh         # 只停前后端
#         ./scripts/dev-stop.sh --all   # 同时停 Postgres / Redis
#
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DEV_DIR="$ROOT/.dev"

log() { printf '\033[1;34m[stop]\033[0m %s\n' "$*"; }
ok()  { printf '\033[1;32m[ ok ]\033[0m %s\n' "$*"; }

kill_pidfile() {
  local f="$1" name="$2"
  if [ -f "$f" ]; then
    local pid; pid="$(cat "$f")"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
    rm -f "$f"
  fi
  # 兜底：按端口/进程名清理
  case "$name" in
    backend)  pkill -f "uvicorn app.main:app" 2>/dev/null || true; lsof -ti:8000 2>/dev/null | xargs -r kill 2>/dev/null || true ;;
    frontend) pkill -f "next dev" 2>/dev/null || true; pkill -f "next-server" 2>/dev/null || true ;;
  esac
  ok "$name 已停止"
}

log "停止后端…"
kill_pidfile "$DEV_DIR/backend.pid" backend
log "停止前端…"
kill_pidfile "$DEV_DIR/frontend.pid" frontend

if [ "${1:-}" = "--all" ]; then
  log "停止 Docker 容器 (Postgres / Redis)…"
  docker stop novel-postgres novel-redis >/dev/null 2>&1 || true
  ok "数据库与 Redis 已停止（数据保留在卷中）"
else
  log "数据库 / Redis 容器保持运行（如需停止：./scripts/dev-stop.sh --all）"
fi
