<div align="center">

# 🐺 Cyber-Deception &mdash; AI 狼人杀

**一个人 + 六个 AI，一场真正的社交博弈。**

你是潜伏的狼人？还是洞察一切的预言家？

在这里，大语言模型不只是工具 —— 它们是你的对手、你的队友、你的猎物。

[![Python](https://img.shields.io/badge/Python-3.9+-3776AB?logo=python&logoColor=white)](https://python.org)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=next.js)](https://nextjs.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Stars](https://img.shields.io/github/stars/你的用户名/cyber-deception?style=social)](https://github.com/你的用户名/cyber-deception)

</div>

---

## 为什么做这个？

市面上有很多 AI 聊天产品，但很少有人让 AI 真正**扮演角色、相互博弈**。

Cyber-Deception 是一个开源实验：把经典的**狼人杀**搬到浏览器里，让 6 个 LLM 驱动的 AI 玩家与 1 个真人同台竞技。每个 AI 都有**独立的身份认知、私有信息和策略思考**，它们会发言、质疑、结盟、欺骗 —— 就像真人一样。

> *"当你凝视 AI 的发言试图找出破绽时，AI 也在分析你的每一句话。"*

---

## 亮点

| | 特性 | 说明 |
|---|---|---|
| 🎭 | **真实角色扮演** | 狼人、预言家、平民 —— AI 完全按角色行为逻辑行动，绝不泄露底牌 |
| 🧠 | **AI 内心独白** | 实时窥探每个 AI 的真实想法，看穿它们的策略与算计 |
| 💬 | **沉浸式时间线** | 发言、投票、夜间行动全部可视化，还原线下狼人杀的紧张感 |
| 🗳️ | **逐票公开** | 每一票实时展示：谁投了谁，一目了然 |
| 🔌 | **即插即用 LLM** | 支持任何 OpenAI 兼容 API（GPT-4o、Claude、Llama、千问、MiniMax…） |
| 🎲 | **Mock 模式** | 无需 API Key 也能跑通完整流程，随时体验 |
| 🌙 | **沉浸氛围** | 暗色主题 + 夜晚动画 + AI 思考脉冲，游戏感拉满 |

---

## 游戏规则速览

```
7 人局 = 2 狼人 + 1 预言家 + 4 平民
```

- **夜晚**：狼人选择刀杀目标（两狼必须一致否则空刀）→ 预言家查验一人
- **白天**：所有存活玩家依次发言 → 投票放逐一人（平票则无人出局）
- **胜负**：狼人全灭 = 好人胜；狼人数 ≥ 好人数 = 狼人胜

你可以选择任意座位（0-6 号），扮演随机分配到的角色。

---

## 快速开始

### 1. 克隆仓库

```bash
git clone https://github.com/你的用户名/cyber-deception.git
cd cyber-deception
```

### 2. 启动后端（Python 3.9+）

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install fastapi "uvicorn[standard]" httpx pydantic pydantic-settings
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 3. 配置大模型（可选）

```bash
cd backend
cp .env.example .env
# 编辑 .env，填写你的 LLM API 信息
```

支持任何 OpenAI 兼容接口。不配置也可以，开局时勾选 **Mock LLM** 即可体验完整流程。

验证连通性：

```bash
python scripts/test_llm_connection.py
```

### 4. 启动前端

```bash
cd frontend
npm install
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)，选个座位，开局！

---

## 技术架构

```
┌──────────────┐     HTTP/JSON     ┌──────────────────┐     OpenAI API     ┌─────────┐
│  Next.js 14  │ ◄──────────────► │  FastAPI Backend  │ ◄────────────────► │   LLM   │
│  (React UI)  │                   │  (Game Engine)    │                    │ Service │
└──────────────┘                   └──────────────────┘                    └─────────┘
```

| 层 | 技术 | 职责 |
|---|---|---|
| **前端** | Next.js 14 + TypeScript | 游戏 UI、状态轮询、操作交互 |
| **后端** | FastAPI + Pydantic | 游戏状态机、规则引擎、AI 调度 |
| **AI** | OpenAI-compatible API | 角色扮演、策略决策、自然语言生成 |

---

## 项目结构

```
cyber-deception/
├── docs/                    # 产品需求文档 & 开发设计
│   ├── CYBER_DECEPTION_PRD.md
│   ├── CYBER_DECEPTION_PRD_V1_WEB_HITL.md
│   └── DEVELOPMENT.md
├── backend/
│   ├── app/
│   │   ├── game/            # 🎮 状态机 & 狼人杀规则
│   │   ├── llm/             # 🤖 LLM 客户端 & Prompt 工程
│   │   └── api/             # 🌐 REST API 路由
│   ├── tests/               # 单元测试
│   ├── scripts/             # 工具脚本
│   └── .env.example         # 环境变量模板
├── frontend/
│   ├── app/                 # Next.js 页面
│   └── lib/                 # API 客户端
└── README.md
```

---

## 接入你自己的大模型

Cyber-Deception 兼容所有 OpenAI Chat Completions 格式的 API：

| 服务 | 配置示例 |
|---|---|
| **OpenAI GPT-4o** | `DEFAULT_LLM_BASE_URL=https://api.openai.com/v1` |
| **Anthropic Claude**（via proxy） | 需要 OpenAI 兼容代理 |
| **阿里云 PAI-EAS** | `DEFAULT_LLM_BASE_URL=http://xxx.pai-eas.aliyuncs.com/api/predict/xxx/v1` |
| **本地 Ollama** | `DEFAULT_LLM_BASE_URL=http://127.0.0.1:11434/v1` |
| **vLLM / TGI** | 指向对应的 `/v1` 端点即可 |

---

## Roadmap

- [x] V1：7 人局单人入局 + AI 狼人杀
- [x] 实时 AI 内心独白
- [x] 逐票投票可视化
- [ ] 多人在线对战（WebSocket）
- [ ] 更多角色（女巫、猎人、守卫）
- [ ] 观战模式 & 对局回放
- [ ] AI 难度分级（新手 / 老手 / 地狱）
- [ ] 移动端适配
- [ ] Docker 一键部署
- [ ] 对局数据持久化（Redis / PostgreSQL）

---

## 贡献

欢迎任何形式的贡献！无论是 Bug 报告、功能建议还是 Pull Request。

1. Fork 本仓库
2. 创建你的分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

---

## 许可证

[MIT License](LICENSE) &mdash; 随意使用，欢迎 Star。

---

<div align="center">

**如果你觉得这个项目有趣，请给一个 Star ⭐ 支持一下！**

[🐛 报告 Bug](https://github.com/你的用户名/cyber-deception/issues) · [💡 功能建议](https://github.com/你的用户名/cyber-deception/issues) · [📖 阅读 PRD](docs/CYBER_DECEPTION_PRD_V1_WEB_HITL.md)

</div>
