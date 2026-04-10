# Cyber-Deception V1 开发设计（狼人杀 Web）

本文档与 [CYBER_DECEPTION_PRD_V1_WEB_HITL.md](./CYBER_DECEPTION_PRD_V1_WEB_HITL.md) 对齐，约定仓库结构、模块边界、API、数据模型与编程规范。实现以本文件与 PRD 为准。

---

## 1. 总体架构

```
┌──────────────┐     HTTPS/JSON      ┌─────────────────────────────┐
│  Next.js Web │ ◄──────────────────► │  FastAPI 后端                │
│  (app/)      │   GET/POST          │  - REST API                  │
└──────────────┘                     │  - 狼人杀状态机 (纯 Python)   │
                                     │  - LLM 调用 (OpenAI 兼容)     │
                                     └─────────────────────────────┘
```

- **前后端分离**：会话状态在服务端；前端不保存完整身份与 AI 私有信息（除人类本人视角接口返回的字段）。
- **推进方式**：人类在轮到己方时 `POST` 提交；**AI 回合由服务端同步执行**（单次请求内可连续调用多名 AI，或拆成「步进」接口，见 §4）。V1 采用 **`POST /api/sessions/{id}/step`**：若当前为 AI 行动则执行一步并返回；前端可循环调用直到 `waiting_for === human_seat` 或终局。

---

## 2. 仓库目录结构（约定）

```
Agent/
├── docs/                          # PRD / 本开发设计
├── backend/
│   ├── pyproject.toml             # Python 3.11+，依赖见内
│   ├── README.md                  # 本地运行、环境变量
│   ├── app/
│   │   ├── main.py                # FastAPI 应用入口
│   │   ├── config.py              # 设置（含 CORS）
│   │   ├── api/
│   │   │   ├── routes.py          # 路由聚合
│   │   │   └── sessions.py        # 会话创建、状态、step、人类提交
│   │   ├── game/
│   │   │   ├── __init__.py
│   │   │   ├── models.py          # Role, Phase, PlayerState, PublicEvent
│   │   │   ├── engine.py          # GameEngine：校验、迁移、胜负
│   │   │   └── rng.py             # 可种子随机（发牌）
│   │   └── llm/
│   │       ├── client.py          # OpenAI 兼容 HTTP 调用
│   │       └── werewolf_prompts.py # 按阶段组 prompt，禁止泄密
│   └── tests/
│       ├── test_engine.py         # 状态机与规则单元测试
│       └── ...
├── frontend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.ts
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx               # 大厅：配置 + 开局
│   │   ├── game/[id]/page.tsx     # 对局页
│   │   └── globals.css
│   └── lib/
│       └── api.ts                 # fetch 封装
├── README.md                      # 一键启动说明
└── .gitignore
```

后续若加 Docker，在根目录增加 `docker-compose.yml`，不强制 V1。

---

## 3. 核心数据模型（与 PRD 对应）

### 3.1 枚举

- `Role`: `WEREWOLF | SEER | VILLAGER`
- `Faction`: `WOLF | GOOD`（预言家、平民均属 GOOD）
- `Phase`: 见下表（字符串与代码常量一致，供前后端 JSON 共用）

| Phase | 含义 |
|-------|------|
| `setup` | 已创建，尚未发牌（可选极短） |
| `night_wolf` | 狼人依次提交刀人目标（见 engine 子状态） |
| `night_seer` | 预言家查验（若预言家已死则跳过） |
| `day_announce` | 公布昨夜死讯（系统事件写入公开时间线） |
| `day_speech` | 轮流发言 |
| `day_vote` | 依次投票 |
| `day_resolve` | 统计票数、放逐、胜负判定 |
| `game_over` | 终局 |

**子状态**（放在 `GameState` 字段，不全用 Phase 爆炸）：

- `night_wolf_picks: dict[seat, target_seat | None]`：本夜每名存活狼已选目标。
- `speech_cursor: int`：`day_speech` 时在「本日发言顺序列表」中的下标。
- `vote_ballots: dict[seat, target_seat | None]`：本日投票。

### 3.2 `GameState`（服务端权威）

- `session_id: str`
- `seed: int | None`
- `players: list[PlayerState]`，长度 7，下标即 `seat` 0..6
  - `role: Role`
- `is_human: bool`
- `alive: bool`
- `death_reason: none | night | exile`
- `phase: Phase`
- `day_index: int`（从 1 开始）
- `public_events: list[PublicEvent]`（公开时间线）
- `seer_checks: list[{seer_seat, target_seat, is_wolf}]`（**全服务端**；仅预言家视角接口下发）
- `inner_monologues: dict[seat, list[str]]`（仅 AI；人类无）
- `winner: none | wolf | good`
- `error: str | none`（AI 失败等）

### 3.3 人类可见 DTO（`GET /state`）

- 始终：`phase`, `day_index`, `public_events`, `alive` 人数摘要
- **若请求带「人类 token / seat」**（V1 可用 `human_seat` query + session id 简化，无登录）：返回 `my_role`, `my_faction`, `wolf_mates`（仅狼）, `seer_checks`（仅预）, `waiting_for_seat`, `inner_monologues`（仅 AI 席位）

**安全注意**：不向错误 seat 泄露他人私有信息；默认 **仅当 `seat == human_seat`** 时返回完整「本人视角」。

---

## 4. HTTP API（V1）

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/sessions` | Body: `{ human_seat: 0-6, seed?: int, llm?: { base_url, api_key?, model, temperature } }` → 创建会话、洗牌、返回 `session_id` 与 **人类视角初始 state** |
| `GET` | `/api/sessions/{id}` | Query: `human_seat` → 返回当前完整人类视角 state + 技术字段 `needs_step` |
| `POST` | `/api/sessions/{id}/step` | Body: `{ human_seat }` → 若当前为 AI：执行 **一步** LLM 或规则步进；若当前为人类：返回 `waiting_for` 不越权执行 |
| `POST` | `/api/sessions/{id}/action` | Body: 依阶段不同：`speak` `{ human_seat, text }` / `wolf_pick` `{ human_seat, target_seat }` / `seer_pick` / `vote` `{ human_seat, target_seat }` |

**AI 步进**：前端在 `waiting_for` 为 AI 时循环调用 `/step` 直到轮到人类或 `game_over`（可加 `max_steps` 防死循环）。

**CORS**：开发环境允许 `localhost:3000`。

---

## 5. 状态机规则（实现要点）

1. **发牌**：7 张角色固定 multiset，洗牌后按 seat 0..6 分配。
2. **狼人夜**：存活狼按 **seat 升序** 依次选目标；仅一名存活狼时 **一次选择即视为刀效**（无需双狼一致）；两名均存活则 **两目标相同才击杀**，否则空刀。
3. **预言家夜**：从当夜仍存活且夜开始时存活者中选目标（PRD：存活玩家）；结果写入 `seer_checks`，**不上墙**。
4. **天亮**：应用狼刀死亡；公开事件仅「X 号死亡 / 平安夜」。
5. **发言**：按 seat 0→6 跳过死者，每名存活者一条发言。
6. **投票**：存活者依次投票，不可投自己、不可弃票；平票无人出局。
7. **胜负**：狼存活数 ≥ 好人存活数 → 狼胜；狼存活数 0 → 好人胜；**每次死人或放逐后立即判定**。

---

## 6. LLM 约定

- **接口**：OpenAI 兼容 `POST {base_url}/v1/chat/completions`（Ollama 同样兼容）。
- **发言**：要求返回 JSON：`{"public_speech": "...", "inner_monologue": "..."}`，解析失败重试 ≤2 次，仍失败则会话 `error` 并停止自动步进。
- **结构化行动**（刀/验/票）：JSON：`{"target_seat": N}`，非法则重试。
- **Prompt**：不得包含其他玩家真实身份列表；仅注入公开时间线 + 本角色私有信息。

---

## 7. 编程规范

### 7.1 Python（backend）

- 版本：**3.9+**（推荐 3.11+）
- 格式化：**Ruff**（format + lint），行宽 100
- 类型：**尽量全面 type hints**；对外 JSON 用 Pydantic v2
- 异步：FastAPI 路由 `async def`；LLM 用 `httpx.AsyncClient`
- 测试：**pytest**；状态机核心 **无 I/O** 部分优先纯函数便于测

### 7.2 TypeScript（frontend）

- **Strict**；ESLint（Next 默认）
- UI：组件函数式、样式可用 CSS / Tailwind；保持可读即可
- API：集中 `lib/api.ts`，类型与后端 DTO 对齐（可手写或后续 openapi 生成）

### 7.3 Git

- `main` 可运行；提交信息英文或中文短句均可，避免无意义 merge noise

---

## 8. 与 PRD 待定项的落地选择

| PRD 待定 | 开发选择（V1 代码） |
|----------|---------------------|
| 断线 | 会话仅内存：**刷新即丢失**（README 说明） |
| AI 失败 | **本局 `error` 终止**，不随机兜底 |
| 单狼刀人 | **一次选择即生效** |

---

## 9. 验收映射

自动化测试覆盖：`tests/test_engine.py` — 平票、双狼不一致空刀、屠边、预言家死后跳过查验等；集成测试可选 mock LLM。

---

## 10. 实现状态（与仓库对齐）

| 模块 | 状态 |
|------|------|
| 狼人杀状态机（2 狼 / 预 / 4 民） | 已实现，见 `backend/app/game/engine.py` |
| REST 会话 API + 内存存储 | 已实现 |
| Mock / OpenAI 兼容 LLM 步进 | 已实现 |
| Next.js 大厅 + 对局页 + AI 泵式步进 | 已实现 |

**说明**：`role_assignment` 仅用于测试注入身份；正式 API 仅使用随机发牌。

**LLM 与密钥**：默认从环境变量 / `backend/.env` 读取 `DEFAULT_LLM_BASE_URL`、`DEFAULT_LLM_MODEL`、`DEFAULT_LLM_API_KEY`；仓库内仅保留 `backend/.env.example` 模板。连通性可运行 `backend/scripts/test_llm_connection.py`。

---

*文档版本：1.1 — 随实现迭代可更新 API 小节。*
