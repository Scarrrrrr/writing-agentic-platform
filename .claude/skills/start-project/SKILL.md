---
name: start-project
description: 一键启动本项目的本地开发环境（前端 Next.js + 后端 FastAPI + PostgreSQL/pgvector + Redis）。当用户说"启动本项目""启动项目""把前后端跑起来""start the project""run the app locally"等意图时使用。
---

# 启动本项目（写作 Agent 平台）

本项目需要同时拉起 4 个服务：PostgreSQL(pgvector)、Redis、后端(FastAPI :8000)、前端(Next.js :3000)。
仓库已封装好一键脚本，**优先直接运行脚本**，不要手动逐步执行。

## 启动

从仓库根目录运行：

```bash
./scripts/dev-start.sh
```

该脚本会自动：确保 `.env` 存在 → 启动 Docker 与数据库容器 → 后端建 venv/装依赖/迁移/启动 → 前端装依赖/启动 → 健康检查。前后端以后台进程运行，日志在 `.dev/backend.log` 与 `.dev/frontend.log`。

启动后向用户报告以下地址：
- 前端：http://localhost:3000
- 后端：http://localhost:8000
- API 文档：http://localhost:8000/docs

## 停止

```bash
./scripts/dev-stop.sh          # 只停前后端，保留数据库（数据不丢）
./scripts/dev-stop.sh --all    # 连同 Postgres / Redis 一起停
```

## 注意事项

- 脚本需要 **Python ≥ 3.11**（系统自带的 3.9 不行）、**Node ≥ 18**、**Docker Desktop**。
- 默认 `MOCK_LLM=true`，无需真实 LLM API Key 即可跑通。若用户要接真实模型，提示其在 `.env` 设置 `OPENAI_API_KEY` 并将 `MOCK_LLM=false`，再重启后端。
- 若 `./scripts/dev-start.sh` 因后台进程在会话结束被回收而需长期运行，建议提示用户在自己的终端窗口运行同样的命令。
- 详细说明见 [docs/本地启动指南.md](../../../docs/本地启动指南.md)。
