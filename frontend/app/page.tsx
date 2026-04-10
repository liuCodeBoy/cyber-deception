"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSession } from "@/lib/api";

const AVATARS = ["🐺", "🧙", "👨‍🌾", "🧝", "🦊", "🧛", "🏹"];
const COLORS = ["#ef4444", "#a78bfa", "#64748b", "#22c55e", "#f59e0b", "#ec4899", "#06b6d4"];

export default function HomePage() {
  const router = useRouter();
  const [seat, setSeat] = useState(0);
  const [seed, setSeed] = useState<string>("");
  const [mock, setMock] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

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
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 16px",
      }}
    >
      {/* Title */}
      <div className="animate-fade" style={{ textAlign: "center", marginBottom: 48 }}>
        <div
          style={{
            fontSize: 64,
            marginBottom: 16,
            filter: "drop-shadow(0 0 20px rgba(246,200,67,0.3))",
          }}
          className="animate-float"
        >
          🐺
        </div>
        <h1
          style={{
            fontSize: "2.4rem",
            fontWeight: 900,
            margin: "0 0 8px",
            background: "linear-gradient(135deg, #f6c843, #ef4444)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            letterSpacing: "0.04em",
          }}
        >
          Cyber-Deception
        </h1>
        <p style={{ fontSize: 18, color: "var(--text-muted)", fontWeight: 500 }}>
          AI 狼人杀 · 人类入局
        </p>
        <p
          style={{
            fontSize: 14,
            color: "var(--text-dim)",
            marginTop: 8,
            maxWidth: 360,
            lineHeight: 1.6,
          }}
        >
          选择座位，与 6 名 AI 同台博弈。<br/>你能看穿 AI 的伪装吗？
        </p>
      </div>

      {/* Seat selection */}
      <form
        onSubmit={onStart}
        className="card card-glow animate-slide"
        style={{ width: "100%", maxWidth: 520, display: "grid", gap: 24 }}
      >
        <div>
          <div
            style={{
              fontSize: 14,
              color: "var(--text-muted)",
              marginBottom: 12,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
            }}
          >
            选择你的座位
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 8,
            }}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((n) => {
              const isSelected = seat === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSeat(n)}
                  style={{
                    padding: "14px 0",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 6,
                    background: isSelected
                      ? `linear-gradient(135deg, ${COLORS[n]}22, ${COLORS[n]}44)`
                      : "var(--bg-deep)",
                    border: isSelected
                      ? `2px solid ${COLORS[n]}`
                      : "1px solid var(--border)",
                    borderRadius: 14,
                    transition: "all .25s ease",
                    boxShadow: isSelected
                      ? `0 0 20px ${COLORS[n]}33`
                      : "none",
                    transform: isSelected ? "scale(1.05)" : "scale(1)",
                  }}
                >
                  <span style={{ fontSize: 28 }}>{AVATARS[n]}</span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: isSelected ? 700 : 500,
                      color: isSelected ? COLORS[n] : "var(--text-muted)",
                    }}
                  >
                    {n} 号
                  </span>
                </button>
              );
            })}
          </div>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-dim)",
              margin: "10px 0 0",
              textAlign: "center",
            }}
          >
            角色随机分配 · 你将扮演狼人、预言家或平民中的一种
          </p>
        </div>

        {/* Advanced toggle */}
        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-dim)",
              fontSize: 13,
              padding: "4px 0",
              cursor: "pointer",
            }}
          >
            {showAdvanced ? "▾" : "▸"} 高级选项
          </button>
          {showAdvanced && (
            <div
              className="animate-fade"
              style={{
                marginTop: 12,
                display: "grid",
                gap: 12,
                padding: 16,
                background: "var(--bg-deep)",
                borderRadius: 12,
                border: "1px solid var(--border)",
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: 13,
                    color: "var(--text-muted)",
                    display: "block",
                    marginBottom: 6,
                  }}
                >
                  随机种子
                </label>
                <input
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  placeholder="留空则每局随机"
                  style={{ fontSize: 13 }}
                />
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: "var(--text-muted)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={mock}
                  onChange={(e) => setMock(e.target.checked)}
                  style={{ width: "auto", accentColor: "var(--gold)" }}
                />
                Mock 模式（AI 随机操作，不调用大模型）
              </label>
            </div>
          )}
        </div>

        {/* Start */}
        <button
          type="submit"
          disabled={loading}
          className="primary"
          style={{
            padding: "16px 24px",
            fontSize: 17,
            fontWeight: 700,
            borderRadius: 14,
            letterSpacing: "0.04em",
          }}
        >
          {loading ? (
            <span className="animate-breathe">正在准备对局…</span>
          ) : (
            "开始游戏"
          )}
        </button>
      </form>

      {err && (
        <div
          className="card animate-fade"
          style={{
            marginTop: 16,
            maxWidth: 520,
            width: "100%",
            borderColor: "var(--red)",
            background: "var(--red-dim)",
          }}
        >
          <p
            style={{
              color: "var(--red)",
              margin: 0,
              whiteSpace: "pre-wrap",
              fontSize: 14,
            }}
          >
            {err}
          </p>
        </div>
      )}

      <p
        style={{
          textAlign: "center",
          color: "var(--text-dim)",
          fontSize: 12,
          marginTop: 32,
        }}
      >
        服务端已配置 LLM 时取消 Mock 即可使用真实 AI
      </p>
    </main>
  );
}
