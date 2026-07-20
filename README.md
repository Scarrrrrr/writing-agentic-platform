# AI 小说写作平台 (Writing Agentic Platform)

基于 AI Agent 的智能小说创作辅助平台，支持大纲生成、角色管理、世界观设定、章节撰写等功能。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 + Shadcn UI |
| 后端 | FastAPI + SQLAlchemy (async) + Alembic |
| AI | LiteLLM（统一调用 OpenAI / Anthropic / DeepSeek） |
| 数据库 | PostgreSQL 16 + pgvector（向量检索） |
| 缓存 | Redis 7 |
| 状态管理 | Zustand + TanStack Query |

## 环境要求

- **Python** >= 3.11（推荐 3.13）
- **Node.js** >= 18
- **Docker** & Docker Compose（用于运行 PostgreSQL 和 Redis）

---

## 快速启动

### 1. 克隆项目

```bash
git clone <your-repo-url>
cd writing-agentic-platform
```

### 2. 配置环境变量

复制环境变量模板：

```bash
cp .env.example .env
```

根据下方 [API Key 配置](#api-key-配置) 章节填入你的 LLM API Key。

### 3. 启动基础设施（PostgreSQL + Redis）

```bash
docker compose up -d
```

等待容器健康后，继续下一步。

### 4. 启动后端

```bash
cd backend

# 创建虚拟环境（请使用 Python >= 3.11）
python3.13 -m venv .venv
source .venv/bin/activate

# 安装依赖
pip install fastapi[standard] uvicorn[standard] "sqlalchemy[asyncio]" asyncpg \
  greenlet alembic pydantic-settings "python-jose[cryptography]" "passlib[bcrypt]" \
  litellm redis pgvector structlog python-multipart httpx tenacity numpy

# 运行数据库迁移
PYTHONPATH=$(pwd) alembic upgrade head

# 启动后端服务（默认端口 8000）
PYTHONPATH=$(pwd) uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

后端 API 文档：[http://localhost:8000/docs](http://localhost:8000/docs)

### 5. 启动前端

新开一个终端：

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务器（默认端口 3000）
npm run dev
```

访问：[http://localhost:3000](http://localhost:3000)

---

## API Key 配置

本项目通过 **LiteLLM** 统一调用多种 LLM 服务，支持以下模型提供商：

### 方式一：使用 OpenAI（推荐）

编辑项目根目录的 `.env` 文件：

```env
OPENAI_API_KEY=sk-your-real-openai-api-key
LITELLM_DEFAULT_MODEL=deepseek/deepseek-v4-flash
MOCK_LLM=false
```

> **重要**：必须将 `MOCK_LLM` 设置为 `false`，否则系统会使用模拟响应，不会真正调用 AI。

### 方式二：使用 Anthropic Claude

```env
ANTHROPIC_API_KEY=sk-ant-your-real-anthropic-api-key
LITELLM_DEFAULT_MODEL=claude-3-opus-20240229
MOCK_LLM=false
```

### 方式三：使用 DeepSeek

```env
DEEPSEEK_API_KEY=sk-your-real-deepseek-api-key
LITELLM_DEFAULT_MODEL=deepseek/deepseek-v4-flash
MOCK_LLM=false
```

### 关于 MOCK_LLM

开发环境下 `.env` 默认设置 `MOCK_LLM=true`，此时 AI 功能会返回模拟数据，**不会消耗任何 API 额度**。  
如需启用真实 AI 功能，请将其改为 `false` 并填入有效的 API Key。

---

## 项目结构

```
writing-agentic-platform/
├── backend/
│   ├── app/
│   │   ├── agent/          # AI Agent（LangGraph 工作流）
│   │   ├── api/v1/         # FastAPI 路由
│   │   ├── core/           # 核心工具（LLM 客户端、流式输出）
│   │   ├── models/         # SQLAlchemy ORM 模型
│   │   ├── schemas/        # Pydantic 请求/响应 Schema
│   │   ├── services/       # 业务逻辑层
│   │   ├── config.py       # 配置管理
│   │   └── main.py         # 应用入口
│   ├── alembic/            # 数据库迁移
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/            # Next.js App Router 页面
│   │   ├── components/     # React 组件
│   │   ├── hooks/          # 自定义 Hooks
│   │   ├── lib/            # 工具函数、API 客户端
│   │   ├── stores/         # Zustand 状态管理
│   │   └── types/          # TypeScript 类型定义
│   └── package.json
├── specs/                  # 产品设计文档
├── docker-compose.yml
└── .env.example
```

## 常见问题

**Q: Docker 容器启动失败，提示端口被占用？**  
A: 检查本地 5432（PostgreSQL）和 6379（Redis）端口是否被其他服务占用，可修改 `docker-compose.yml` 中的端口映射。

**Q: 后端启动报 ModuleNotFoundError？**  
A: 确保在启动命令前加上 `PYTHONPATH=$(pwd)`，将 backend 目录加入 Python 模块搜索路径。

**Q: AI 功能没有响应或返回假数据？**  
A: 检查 `.env` 中 `MOCK_LLM=false` 且对应提供商的 API Key 已正确填写，重启后端服务使配置生效。
