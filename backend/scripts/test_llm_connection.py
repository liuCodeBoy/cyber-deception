#!/usr/bin/env python3
"""
测试 backend/.env 中的 DEFAULT_LLM_* 能否连通 OpenAI 兼容接口。

**仅依赖 Python 标准库**，可在任意解释器下用 Code Runner 运行（无需安装 pydantic/httpx）。

用法：
  python scripts/test_llm_connection.py
（建议在仓库中从 `backend/` 目录执行；脚本会自动定位同目录下的 `.env`）

成功则打印响应摘要；失败则打印错误（勿在日志中粘贴完整 API Key）。
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

_backend_root = Path(__file__).resolve().parent.parent
_ENV_PATH = _backend_root / ".env"


def _load_env_file(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            continue
        key, _, val = line.partition("=")
        key, val = key.strip(), val.strip()
        if val.startswith('"') and val.endswith('"'):
            val = val[1:-1].replace('\\"', '"')
        elif val.startswith("'") and val.endswith("'"):
            val = val[1:-1]
        out[key] = val
    return out


def main() -> int:
    file_env = _load_env_file(_ENV_PATH)
    base_url = os.environ.get("DEFAULT_LLM_BASE_URL") or file_env.get("DEFAULT_LLM_BASE_URL", "")
    model = os.environ.get("DEFAULT_LLM_MODEL") or file_env.get("DEFAULT_LLM_MODEL", "minimax_m2")
    api_key = os.environ.get("DEFAULT_LLM_API_KEY") or file_env.get("DEFAULT_LLM_API_KEY", "")

    if not base_url:
        print(
            "错误：未设置 DEFAULT_LLM_BASE_URL（请在 backend/.env 或环境变量中配置）。",
            file=sys.stderr,
        )
        print(f"查找的 .env 路径: {_ENV_PATH}", file=sys.stderr)
        return 1

    if not api_key:
        print("提示：DEFAULT_LLM_API_KEY 为空，若网关要求 Bearer 则可能 401", file=sys.stderr)

    url = base_url.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": "只输出一个词：OK"},
            {"role": "user", "content": "连通测试"},
        ],
        "temperature": 0.0,
    }
    body = json.dumps(payload).encode("utf-8")

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    print("base_url:", base_url)
    print("model:", model)
    print("POST:", url)
    print("请求中…")

    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            raw = resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")[:800]
        print("HTTP 错误:", e.code, e.reason)
        print("响应片段:", err_body)
        return 2
    except OSError as e:
        print("请求失败:", type(e).__name__, str(e)[:500])
        return 2

    try:
        data = json.loads(raw)
        text = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, json.JSONDecodeError) as e:
        print("解析响应失败:", e)
        print("原始片段:", raw[:800])
        return 3

    preview = (text or "").strip().replace("\n", " ")[:200]
    print("响应片段:", preview)
    print("连通测试完成。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
