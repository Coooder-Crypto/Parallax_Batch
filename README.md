# Batch App

面向 Parallax 的轻量批处理示例，包含一个 FastAPI 后端和一个 Next.js 前端。后端负责扫描输入目录、向本地 Parallax 节点发起推理请求并跟踪任务状态；前端提供创建 Job、查看进度和任务详情的界面。

> 黑客松赛道定位：**构建应用（实用应用奖）**  
> 本项目示例如何在本地设备上用 Parallax 搭建个人 AI 助理 / Agent 工作流 / 创新工具，并展示本地部署与批处理调度的组合。

## 目录
- `backend/`：FastAPI 服务（默认端口 `4000`），管理 Job/Task、调度策略和与 Parallax 的 HTTP 交互。
- `frontend/`：Next.js 界面（开发端口 `3001`），通过 Next API 路由代理到后端。

## 依赖与准备
- Python 3.11+
- Node.js 18+
- 本地 Parallax 节点（默认监听 `http://localhost:3000`），用于实际的 `/v1/chat/completions` 推理请求。
- 将待处理文件放在 `WORKSPACE_ROOT` 下；批处理会把输出写回同一根目录内。

## 启动后端（FastAPI）
1. 可选：创建虚拟环境并安装依赖
   ```bash
   cd /Users/coooder/Code/AI/parallax
   python -m venv .venv && source .venv/bin/activate
   pip install -e .
   ```
   （如果只想跑样例，也可以只安装 `fastapi uvicorn httpx pydantic`）
2. 配置可选环境变量：
   - `PARALLAX_BASE_URL`：Parallax 服务地址，默认 `http://localhost:3000`
   - `PARALLAX_CHAT_PATH`：聊天接口路径，默认 `/v1/chat/completions`
   - `WORKSPACE_ROOT`：输入/输出所在的根目录，默认项目根目录
   - `MAX_CONCURRENT_TASKS`：并发任务数，默认 `2`
3. 启动服务（默认端口 `4000`）：
   ```bash
   uvicorn batch_app.backend.main:app --reload --port 4000
   ```

## 启动前端（Next.js）
1. 安装依赖并启动开发服务器（端口 `3001`，避免与 Parallax 冲突）：
   ```bash
   cd /Users/coooder/Code/AI/parallax/batch_app/frontend
   pnpm install   # 或 npm install / yarn
   pnpm dev       # 或 npm run dev / yarn dev
   ```
2. 前端的 API 路由会代理到 `http://localhost:4000` 的后端，无需额外 CORS 设置。

## 使用流程
1. 确保 Parallax 已在本地运行并监听 `PARALLAX_BASE_URL`。
2. 将要处理的文件放入 `WORKSPACE_ROOT` 下某个输入目录。
3. 在前端界面填写 Job 名称、任务类型（作为系统提示词）、输入/输出目录和调度策略，然后点击“Launch job”。
4. 界面会每隔 ~2 秒轮询 `/api/jobs` 与 `/api/jobs/{id}/tasks`，展示 Job 状态、进度条和任务级别的错误信息。
5. 后端会自动创建输出目录，任务写出的文件路径与输入目录的相对结构保持一致。

### 黑客松快速演示脚本
1. 终端 A：启动 Parallax（示例：`parallax run --port 3000 --model ...`）。
2. 终端 B：启动后端 `uvicorn batch_app.backend.main:app --port 4000 --reload`。
3. 终端 C：前端目录跑 `pnpm dev`（端口 3001），浏览器访问 `http://localhost:3001`。
4. 在 UI 创建 Job，指向包含文本文件的输入目录，观察队列进度和任务卡片。

### ASCII 架构示意
```
┌─────────────────────┐        ┌───────────────────────┐
│    Next.js 前端      │  REST  │ FastAPI 后端 (4000)   │
│ (表单 / 仪表盘) ────▶│  /jobs │ - 扫描输入目录        │
└─────────────────────┘        │ - 调度 & 任务状态      │
          ▲                    │ - 调 Parallax /chat    │
          │                    └───────────┬───────────┘
          │                                │
          │                                ▼
          │                      ┌────────────────────┐
          │                      │ Parallax 本地节点   │
          │                      │ /v1/chat/completions│
          │                      └─────────┬──────────┘
          │                                │
          │               推理输出写入     ▼
          └───────────────────────────┌──────────────┐
                                      │ WORKSPACE_ROOT│
                                      │ 输入/输出目录 │
                                      └──────────────┘
```

## HTTP 接口（后端）
- `POST /jobs`：创建并启动一个 Job  
  请求字段：`name`, `task_type`, `input_dir`, `output_dir`, `strategy`（`SHORT_FIRST`|`FIFO`），可选 `model`
- `GET /jobs`：列出所有 Job，带任务汇总（queued/running/succeeded/failed/cancelled/total）
- `GET /jobs/{job_id}`：获取单个 Job
- `GET /jobs/{job_id}/tasks`：列出 Job 下的任务，含状态、尝试次数和最后错误

路径安全：`input_dir`/`output_dir` 会被限制在 `WORKSPACE_ROOT` 内，避免写出到根目录之外。

## 提示
- 调度策略：`SHORT_FIRST` 会优先调度估算 token 数较小的文件，`FIFO` 维持扫描顺序。
- 若看到“Backend is not reachable...”提示，确认 `uvicorn` 4000 端口已启动且 Parallax 正常运行。
- 想调整吞吐，可提高 `MAX_CONCURRENT_TASKS`，但请根据本地算力和 Parallax 配置谨慎调大。
- 如果用于 Agent 工作流，可将 `task_type` 设为“rewrite for retrieval”“generate metadata”“fix OCR”等，让输出目录直接供下游 Agent / RAG 使用。
