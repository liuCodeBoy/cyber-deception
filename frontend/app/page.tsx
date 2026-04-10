"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSession } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const [seat, setSeat] = useState(0);
  const [seed, setSeed] = useState<string>("");
  const [mock, setMock] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onStart(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const s = await createSession({
        human_seat: seat,
        seed: seed === "" ? undefined : parseInt(seed, 10),
        mock_llm: mock,
      });
      router.push(`/game/${s.session_id}?seat=${seat}`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: "64px auto", padding: "0 16px" }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <h1 style={{ fontSize: "1.6rem", marginBottom: 8 }}>
          🐺 Cyber-Deception
        </h1>
        <p style={{ color: "#8b949e", fontSize: 15, margin: 0 }}>
          AI 狼人杀 · 人类入局模式
        </p>
        <p style={{ color: "#484f58", fontSize: 13, marginTop: 8 }}>
          选择座位，与 6 名 AI 同台博弈
        </p>
      </div>

      <form onSubmit={onStart} className="card" style={{ display: "grid", gap: 16 }}>
        <div>
          <label style={{ fontSize: 14, color: "#8b949e", display: "block", marginBottom: 6 }}>
            选择你的座位
          </label>
          <div style={{ display: "flex", gap: 6 }}>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSeat(n)}
                style={{
                  flex: 1,
                  padding: "10px 0",
                  background: seat === n ? "#238636" : "#21262d",
                  borderColor: seat === n ? "#238636" : "#30363d",
                  color: seat === n ? "#fff" : "#8b949e",
                  fontWeight: seat === n ? 700 : 400,
                }}
              >
                {n}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 12, color: "#484f58", margin: "6px 0 0" }}>
            开局后随机分配身份（狼人 / 预言家 / 平民），你无法提前得知
          </p>
        </div>

        <div>
          <label style={{ fontSize: 14, color: "#8b949e", display: "block", marginBottom: 6 }}>
            随机种子（可选）
          </label>
          <input
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder="留空则每局随机"
          />
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "#8b949e" }}>
          <input
            type="checkbox"
            checked={mock}
            onChange={(e) => setMock(e.target.checked)}
            style={{ width: "auto" }}
          />
          Mock 模式（AI 随机操作，不调用真实模型）
        </label>

        <button
          type="submit"
          disabled={loading}
          className="primary"
          style={{ padding: "12px 16px", fontSize: 15 }}
        >
          {loading ? "创建中…" : "开始游戏 →"}
        </button>
      </form>

      {err && (
        <div className="card" style={{ marginTop: 16, borderColor: "#f85149" }}>
          <p style={{ color: "#f85149", margin: 0, whiteSpace: "pre-wrap", fontSize: 14 }}>{err}</p>
        </div>
      )}

      <p style={{ textAlign: "center", color: "#484f58", fontSize: 12, marginTop: 24 }}>
        服务端已配置 LLM 接口时取消 Mock 即可使用真实 AI
      </p>
    </main>
  );
}
