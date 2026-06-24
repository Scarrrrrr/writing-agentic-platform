#!/usr/bin/env bash
#
# 一键启动本项目的本地开发环境：
#   - 基础设施：PostgreSQL (pgvector) + Redis（通过 Docker）
#   - 后端：FastAPI (uvicorn, 端口 8000)
#   - 前端：Next.js (端口 3000)
#
# 用法：  ./scripts/dev-start.sh
# 停止：  ./scripts/dev-stop.sh
#
set -euo pipefail

# ---- 路径 ----
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
DEV_DIR="$ROOT/.dev"
mkdir -p "$DEV_DIR"

log()  { printf '\033[1;34m[start]\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m[ ok ]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[fail]\033[0m %s\n' "$*" >&2; exit 1; }

# ---- 1. 环境变量文件 ----
if [ ! -f "$ROOT/.env" ]; then
  log "未找到 .env，从 .env.example 复制（默认 MOCK_LLM=true，无需真实 API Key）"
  cp "$ROOT/.env.example" "$ROOT/.env"
fi

# ---- 2. 确保 Docker 守护进程运行 ----
log "检查 Docker 守护进程…"
if ! docker info >/dev/null 2>&1; then
  log "Docker 未运行，尝试启动 Docker Desktop…"
  open -a Docker >/dev/null 2>&1 || die "无法启动 Docker Desktop，请手动启动后重试"
  for i in $(seq 1 40); do
    docker info >/dev/null 2>&1 && break
    sleep 3
  done
  docker info >/dev/null 2>&1 || die "等待 Docker 守护进程超时"
fi
ok "Docker 就绪"

# ---- 3. 启动 PostgreSQL + Redis ----
log "启动数据库与 Redis 容器…"
# 容器名在 docker-compose.yml 中是固定的 (novel-postgres / novel-redis)。
# 若容器已存在（可能由其它目录的 compose 工程创建），直接 start，避免名称冲突；否则用 compose 创建。
start_or_create() {
  local name="$1"
  if docker ps --format '{{.Names}}' | grep -qx "$name"; then
    return 0  # 已在运行
  fi
  if docker ps -a --format '{{.Names}}' | grep -qx "$name"; then
    docker start "$name" >/dev/null
  else
    return 1  # 不存在，交给 compose
  fi
}
if ! start_or_create novel-postgres || ! start_or_create novel-redis; then
  (cd "$ROOT" && docker compose up -d) >/dev/null
fi
# 等待 Postgres healthy
log "等待 PostgreSQL 就绪…"
for i in $(seq 1 30); do
  s="$(docker inspect -f '{{.State.Health.Status}}' novel-postgres 2>/dev/null || echo unknown)"
  [ "$s" = "healthy" ] && break
  sleep 2
done
ok "数据库与 Redis 就绪"

# ---- 4. 后端 ----
log "准备后端…"
# 选择 Python >= 3.11
PYBIN=""
for cand in python3.13 python3.12 python3.11; do
  if command -v "$cand" >/dev/null 2>&1; then PYBIN="$cand"; break; fi
done
[ -n "$PYBIN" ] || die "未找到 Python >= 3.11（需要 python3.11/3.12/3.13）"

if [ ! -x "$BACKEND/.venv/bin/uvicorn" ]; then
  log "创建虚拟环境并安装后端依赖（首次较慢）…"
  "$PYBIN" -m venv "$BACKEND/.venv"
  "$BACKEND/.venv/bin/python" -m pip install --upgrade pip -q
  "$BACKEND/.venv/bin/python" -m pip install -q \
    "fastapi[standard]" "uvicorn[standard]" "sqlalchemy[asyncio]" asyncpg \
    greenlet alembic pydantic-settings "python-jose[cryptography]" "passlib[bcrypt]" \
    litellm redis pgvector structlog python-multipart httpx tenacity numpy
fi

log "运行数据库迁移…"
set -a; . "$ROOT/.env"; set +a
( cd "$BACKEND" && PYTHONPATH="$BACKEND" "$BACKEND/.venv/bin/alembic" upgrade head >/dev/null )

log "启动后端 (uvicorn :8000)…"
( cd "$BACKEND" && PYTHONPATH="$BACKEND" "$BACKEND/.venv/bin/uvicorn" app.main:app \
    --host 0.0.0.0 --port 8000 --reload >"$DEV_DIR/backend.log" 2>&1 & echo $! >"$DEV_DIR/backend.pid" )

# ---- 5. 前端 ----
log "准备前端…"
if [ ! -d "$FRONTEND/node_modules" ]; then
  log "安装前端依赖（首次较慢）…"
  ( cd "$FRONTEND" && npm install )
fi
log "启动前端 (next dev :3000)…"
( cd "$FRONTEND" && npm run dev >"$DEV_DIR/frontend.log" 2>&1 & echo $! >"$DEV_DIR/frontend.pid" )

# ---- 6. 健康检查 ----
log "等待服务就绪…"
for i in $(seq 1 30); do
  curl -s -o /dev/null "http://localhost:8000/docs" && break
  sleep 2
done
for i in $(seq 1 30); do
  code="$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000 2>/dev/null || echo 000)"
  [ "$code" != "000" ] && break
  sleep 2
done

echo
ok "全部启动完成！"
echo "  前端：    http://localhost:3000"
echo "  后端：    http://localhost:8000"
echo "  API 文档：http://localhost:8000/docs"
echo
echo "  日志： $DEV_DIR/backend.log  |  $DEV_DIR/frontend.log"
echo "  停止： ./scripts/dev-stop.sh"
