# Cyber-Deception Backend

## 开发

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## 环境变量

复制 `.env.example` 为 `.env`（`.env` 已被 Git 忽略，勿提交）。

| 变量 | 说明 |
|------|------|
| `DEFAULT_LLM_BASE_URL` | OpenAI 兼容根路径，须以 `/v1` 结尾 |
| `DEFAULT_LLM_MODEL` | 如 `minimax_m2` |
| `DEFAULT_LLM_API_KEY` | Bearer Token，仅服务端使用 |
| `CORS_ORIGINS` | 默认包含 `http://localhost:3000` |

测试连通：`python scripts/test_llm_connection.py`（在 `backend/` 目录执行；**仅用标准库**，也可用 VS Code Code Runner 直接跑脚本）。

## 测试

```bash
pytest
```

## API 摘要

- `POST /api/sessions`：创建局；`mock_llm: true` 可在无模型时随机走完整流程
