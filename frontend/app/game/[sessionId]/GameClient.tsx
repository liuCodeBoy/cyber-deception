"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SessionView } from "@/lib/api";
import {
  getSession,
  stepSession,
  submitSeerPick,
  submitSpeech,
  submitVote,
  submitWolfPick,
} from "@/lib/api";

const ROLE_CN: Record<string, string> = {
  werewolf: "🐺 狼人",
  seer: "🔮 预言家",
  villager: "👤 平民",
};

const PHASE_CN: Record<string, string> = {
  night_wolf: "🌙 夜晚 · 狼人行动",
  night_seer: "🌙 夜晚 · 预言家查验",
  day_speech: "☀️ 白天 · 公开讨论",
  day_vote: "🗳️ 白天 · 投票放逐",
  day_resolve: "📊 结算中",
  game_over: "🏁 游戏结束",
  setup: "⏳ 准备中",
};

function roleCn(r: string | null): string {
  return r ? ROLE_CN[r] || r : "???";
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export default function GameClient({
  sessionId,
  humanSeat,
}: {
  sessionId: string;
  humanSeat: number;
}) {
  const [s, setS] = useState<SessionView | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [speech, setSpeech] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiThinkingSeat, setAiThinkingSeat] = useState<number | null>(null);
  const pumpOnce = useRef(false);
  const timelineRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      if (timelineRef.current) {
        timelineRef.current.scrollTop = timelineRef.current.scrollHeight;
      }
    });
  }, []);

  const refresh = useCallback(async () => {
    const v = await getSession(sessionId, humanSeat);
    setS(v);
    return v;
  }, [sessionId, humanSeat]);

  const pumpAi = useCallback(async () => {
    let cur = await getSession(sessionId, humanSeat);
    setS(cur);
    scrollToBottom();
    for (let i = 0; i < 200; i++) {
      if (cur.phase === "game_over" || cur.error) break;
      if (cur.waiting?.kind === "human") break;
      if (cur.waiting?.kind === "ai") {
        setAiThinkingSeat(cur.waiting.seat);
        cur = await stepSession(sessionId, humanSeat);
        setS(cur);
        scrollToBottom();
        setAiThinkingSeat(null);
        await sleep(400);
        continue;
      }
      break;
    }
    setAiThinkingSeat(null);
  }, [sessionId, humanSeat, scrollToBottom]);

  useEffect(() => {
    if (pumpOnce.current) return;
    pumpOnce.current = true;
    void (async () => {
      try {
        await pumpAi();
      } catch (e: unknown) {
        setLoadErr(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [pumpAi]);

  async function onHumanAction(fn: () => Promise<SessionView>) {
    setBusy(true);
    setLoadErr(null);
    try {
      await fn();
      await pumpAi();
    } catch (e: unknown) {
      setLoadErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /* ── 加载 / 错误 ────────────────────────────────────── */

  if (loadErr && !s) {
    return (
      <main style={{ padding: 32, maxWidth: 560, margin: "0 auto" }}>
        <div className="card" style={{ textAlign: "center" }}>
          <p style={{ color: "#f85149", fontSize: 16 }}>{loadErr}</p>
          <Link href="/" style={{ display: "inline-block", marginTop: 16 }}>
            <button className="primary">返回大厅重新开局</button>
          </Link>
        </div>
      </main>
    );
  }

  if (!s) {
    return (
      <main style={{ padding: 32, textAlign: "center" }}>
        <p style={{ fontSize: 18, color: "#8b949e" }}>加载中…</p>
      </main>
    );
  }

  /* ── 状态计算 ────────────────────────────────────── */

  const isMyTurn = s.waiting?.kind === "human" && s.waiting.seat === humanSeat;
  const aliveTargets = s.players_summary.filter((p) => p.alive && p.seat !== humanSeat);
  const isOver = s.phase === "game_over";
  const isNight = s.phase === "night_wolf" || s.phase === "night_seer";
  const currentThinkingPhaseLabel =
    aiThinkingSeat !== null
      ? s.phase === "night_wolf"
        ? "夜间行动"
        : s.phase === "night_seer"
          ? "查验目标"
          : s.phase === "day_speech"
            ? "组织发言"
            : s.phase === "day_vote"
              ? "投票决策"
              : "思考"
      : "";

  return (
    <main style={{ maxWidth: 1060, margin: "0 auto", padding: "16px 16px 80px" }}>
      {loadErr && (
        <div
          style={{
            color: "#f85149",
            marginBottom: 12,
            padding: 12,
            background: "#2a1215",
            borderRadius: 8,
            fontSize: 14,
          }}
        >
          {loadErr}{" "}
          <Link href="/">返回大厅</Link>
        </div>
      )}

      {/* ══════ 顶部 ══════ */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
        }}
      >
        <h1 style={{ fontSize: "1.2rem", margin: 0 }}>Cyber-Deception · 狼人杀</h1>
        <Link href="/">
          <button style={{ fontSize: 13 }}>返回大厅</button>
        </Link>
      </header>

      {/* ══════ 状态栏 ══════ */}
      <div
        className="card"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: 16,
          marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
            {PHASE_CN[s.phase] || s.phase}
            <span
              style={{
                fontSize: 13,
                color: "#8b949e",
                marginLeft: 8,
                fontWeight: 400,
              }}
            >
              第 {s.day_index} 天
            </span>
          </div>
          <div style={{ fontSize: 14, color: "#8b949e" }}>
            你是{" "}
            <strong style={{ color: "#e6edf3" }}>{roleCn(s.my_role)}</strong>
            {s.my_faction === "wolf" ? (
              <span style={{ color: "#f85149" }}>（狼人阵营）</span>
            ) : (
              <span style={{ color: "#3fb950" }}>（好人阵营）</span>
            )}
            {s.wolf_mates && s.wolf_mates.length > 0 && (
              <span style={{ marginLeft: 8 }}>
                狼队友：{s.wolf_mates.map((m) => `${m} 号`).join("、")}
              </span>
            )}
          </div>
        </div>
        <div style={{ textAlign: "right", minWidth: 160 }}>
          {aiThinkingSeat !== null && (
            <div style={{ color: "#d29922", fontSize: 13 }}>
              <span className="pulse-dot" /> {aiThinkingSeat} 号 AI 正在{currentThinkingPhaseLabel}…
            </div>
          )}
          {isMyTurn && !busy && (
            <span
              style={{ color: "#3fb950", fontSize: 13, fontWeight: 600 }}
            >
              ✨ 轮到你行动了！
            </span>
          )}
          {busy && (
            <span style={{ color: "#d29922", fontSize: 13 }}>处理中…</span>
          )}
        </div>
      </div>

      {/* ══════ 玩家座位一览 ══════ */}
      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16,
          justifyContent: "center",
        }}
      >
        {s.players_summary.map((p) => {
          const isMe = p.seat === humanSeat;
          const isThinking = aiThinkingSeat === p.seat;
          return (
            <div
              key={p.seat}
              style={{
                padding: "8px 14px",
                borderRadius: 20,
                fontSize: 13,
                background: isThinking
                  ? "#d2992222"
                  : isMe
                    ? "#1f6feb22"
                    : "#21262d",
                border: isThinking
                  ? "1px solid #d29922"
                  : isMe
                    ? "1px solid #1f6feb"
                    : "1px solid #30363d",
                opacity: p.alive ? 1 : 0.35,
                textDecoration: p.alive ? "none" : "line-through",
                transition: "all 0.3s",
                position: "relative" as const,
              }}
            >
              {p.seat} 号{isMe ? "（你）" : ""}
              {isOver && p.role ? ` ${roleCn(p.role)}` : ""}
              {!p.alive && " 💀"}
              {isThinking && (
                <span
                  style={{
                    position: "absolute",
                    top: -4,
                    right: -4,
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: "#d29922",
                    animation: "pulse 1s infinite",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* ══════ 夜晚氛围提示 ══════ */}
      {isNight && !isMyTurn && aiThinkingSeat !== null && (
        <div
          className="card"
          style={{
            textAlign: "center",
            marginBottom: 16,
            background: "#0d1117",
            border: "1px solid #21262d",
          }}
        >
          <div style={{ fontSize: 24, marginBottom: 8 }}>🌙</div>
          <div style={{ fontSize: 14, color: "#8b949e" }}>
            夜幕降临，{aiThinkingSeat} 号玩家正在暗中行动…
          </div>
        </div>
      )}

      {/* ══════ 游戏结束 ══════ */}
      {isOver && (
        <div className="card" style={{ marginBottom: 16, textAlign: "center" }}>
          <h2 style={{ margin: "0 0 8px", fontSize: "1.3rem" }}>
            {s.winner === "wolf" ? "🐺 狼人阵营获胜" : "🎉 好人阵营获胜"}
          </h2>
          <p style={{ color: "#8b949e", margin: "0 0 12px" }}>
            {s.winner === "wolf"
              ? "狼人成功隐藏了自己，好人未能识破欺骗。"
              : "好人齐心协力，将所有狼人放逐出局！"}
          </p>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {s.role_reveal?.map((p) => (
              <div
                key={p.seat}
                style={{
                  padding: "8px 16px",
                  borderRadius: 8,
                  background:
                    p.role === "werewolf" ? "#f8514922" : "#3fb95022",
                  border: `1px solid ${p.role === "werewolf" ? "#f85149" : "#3fb950"}`,
                  fontSize: 14,
                }}
              >
                <strong>{p.seat} 号</strong>
                {p.is_human ? "（你）" : ""}
                <br />
                <span>{roleCn(p.role)}</span>
                <br />
                <span style={{ fontSize: 12, color: "#8b949e" }}>
                  {p.alive ? "存活" : "已出局"}
                </span>
              </div>
            ))}
          </div>
          <Link href="/" style={{ display: "inline-block", marginTop: 16 }}>
            <button className="primary">再来一局</button>
          </Link>
        </div>
      )}

      {/* ══════ 主体：时间线 + 右栏 ══════ */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 16 }}>
        {/* ── 公开时间线 ── */}
        <div>
          <h3 style={{ fontSize: 15, margin: "0 0 8px", color: "#8b949e" }}>
            📢 公开信息时间线
          </h3>
          <div
            ref={timelineRef}
            className="card"
            style={{ maxHeight: 520, overflowY: "auto", padding: 0 }}
          >
            {s.public_events.length === 0 && (
              <p
                style={{
                  color: "#484f58",
                  padding: 16,
                  textAlign: "center",
                }}
              >
                暂无信息，等待夜晚结束…
              </p>
            )}
            {s.public_events.map((ev, i) => {
              const meta = (ev.meta || {}) as Record<string, unknown>;
              const isSpeech = ev.kind === "speech";
              const isVoteCast = ev.kind === "vote_cast";
              const speaker = isSpeech ? (meta.speaker as number | undefined) : undefined;
              const isHumanSpeech = speaker === humanSeat;
              const voter = isVoteCast ? (meta.voter as number | undefined) : undefined;
              const voteTarget = isVoteCast ? (meta.target as number | undefined) : undefined;
              const isHumanVote = voter === humanSeat;

              if (isSpeech) {
                return (
                  <div
                    key={i}
                    style={{
                      padding: "12px 16px",
                      borderBottom:
                        i < s.public_events.length - 1
                          ? "1px solid #21262d"
                          : "none",
                      background: isHumanSpeech ? "#1f6feb0a" : "transparent",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: "#8b949e",
                        marginBottom: 6,
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        💬{" "}
                        <strong
                          style={{
                            color: isHumanSpeech ? "#58a6ff" : "#c9d1d9",
                          }}
                        >
                          {typeof speaker === "number" ? speaker : "?"} 号玩家
                        </strong>
                        {isHumanSpeech && (
                          <span style={{ color: "#58a6ff" }}>（你）</span>
                        )}
                      </span>
                      <span>第 {ev.day} 天</span>
                    </div>
                    <div
                      style={{
                        fontSize: 14,
                        lineHeight: 1.7,
                        padding: "8px 12px",
                        background: isHumanSpeech ? "#1f6feb11" : "#161b2240",
                        borderRadius: 8,
                        borderLeft: isHumanSpeech
                          ? "3px solid #1f6feb"
                          : "3px solid #30363d",
                      }}
                    >
                      {ev.text}
                    </div>
                  </div>
                );
              }

              if (isVoteCast) {
                return (
                  <div
                    key={i}
                    style={{
                      padding: "8px 16px",
                      borderBottom:
                        i < s.public_events.length - 1
                          ? "1px solid #21262d"
                          : "none",
                      background: isHumanVote ? "#a371f711" : "#161b2240",
                    }}
                  >
                    <div style={{ fontSize: 13, color: "#a371f7" }}>
                      🗳️{" "}
                      <strong style={{ color: isHumanVote ? "#58a6ff" : "#c9d1d9" }}>
                        {typeof voter === "number" ? voter : "?"} 号
                      </strong>
                      {isHumanVote && (
                        <span style={{ color: "#58a6ff" }}>（你）</span>
                      )}{" "}
                      投票放逐 →{" "}
                      <strong style={{ color: "#f85149" }}>
                        {typeof voteTarget === "number" ? voteTarget : "?"} 号
                      </strong>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={i}
                  style={{
                    padding: "10px 16px",
                    borderBottom:
                      i < s.public_events.length - 1
                        ? "1px solid #21262d"
                        : "none",
                    background: "#161b2280",
                  }}
                >
                  <div style={{ fontSize: 13, color: "#d29922" }}>
                    📋 {ev.text}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── 右栏：AI 心里话 + 私有信息 ── */}
        <div>
          <h3 style={{ fontSize: 15, margin: "0 0 8px", color: "#8b949e" }}>
            🧠 AI 内心独白
          </h3>
          <div className="card" style={{ maxHeight: 520, overflowY: "auto" }}>
            {Object.keys(s.inner_monologues).length === 0 && (
              <p
                style={{
                  color: "#484f58",
                  textAlign: "center",
                  fontSize: 13,
                }}
              >
                AI 发言后将显示其内心真实想法
              </p>
            )}
            {Object.entries(s.inner_monologues).map(([seat, lines]) => (
              <div key={seat} style={{ marginBottom: 16 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 6,
                    color: "#d29922",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  🤖 {seat} 号玩家的内心
                  {aiThinkingSeat === Number(seat) && (
                    <span
                      style={{
                        fontSize: 11,
                        color: "#8b949e",
                        fontWeight: 400,
                      }}
                    >
                      (思考中…)
                    </span>
                  )}
                </div>
                {lines.map((line, i) => (
                  <div
                    key={i}
                    style={{
                      fontSize: 13,
                      color: "#8b949e",
                      padding: "8px 10px",
                      background: "#0d1117",
                      borderRadius: 6,
                      marginBottom: 4,
                      fontStyle: "italic",
                      lineHeight: 1.6,
                      borderLeft: "2px solid #d2992244",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        color: "#484f58",
                        display: "block",
                        marginBottom: 2,
                      }}
                    >
                      第 {i + 1} 轮思考
                    </span>
                    {line}
                  </div>
                ))}
              </div>
            ))}

            {s.seer_checks && s.seer_checks.length > 0 && (
              <div
                style={{
                  borderTop: "1px solid #30363d",
                  paddingTop: 12,
                  marginTop: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 6,
                    color: "#a371f7",
                  }}
                >
                  🔮 你的查验记录
                </div>
                {s.seer_checks.map((c, i) => (
                  <div key={i} style={{ fontSize: 13, padding: "4px 0" }}>
                    {c.target_seat} 号 →{" "}
                    <span
                      style={{
                        color: c.is_wolf ? "#f85149" : "#3fb950",
                        fontWeight: 600,
                      }}
                    >
                      {c.is_wolf ? "🐺 狼人" : "👤 好人"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ══════ 操作区 ══════ */}
      {!isOver && !s.error && (
        <div className="card" style={{ marginTop: 16 }}>
          {!isMyTurn && aiThinkingSeat === null && !busy && (
            <div
              style={{ display: "flex", alignItems: "center", gap: 12 }}
            >
              <span style={{ color: "#8b949e", fontSize: 14 }}>
                等待其他玩家行动…
              </span>
              <button
                onClick={() => void onHumanAction(refresh)}
                style={{ fontSize: 13 }}
              >
                刷新
              </button>
            </div>
          )}

          {aiThinkingSeat !== null && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                color: "#d29922",
                fontSize: 14,
              }}
            >
              <span className="pulse-dot" />
              <span>
                {aiThinkingSeat} 号 AI 玩家正在{currentThinkingPhaseLabel}…
              </span>
            </div>
          )}

          {isMyTurn && s.phase === "night_wolf" && (
            <ActionPanel
              title="🐺 选择今晚刀杀的目标"
              subtitle="与狼队友选择同一目标才能成功击杀，选错则空刀"
              targets={aliveTargets}
              onPick={(t) =>
                onHumanAction(() => submitWolfPick(sessionId, humanSeat, t))
              }
              disabled={busy}
              humanSeat={humanSeat}
            />
          )}

          {isMyTurn && s.phase === "night_seer" && (
            <ActionPanel
              title="🔮 选择今晚查验的目标"
              subtitle="查验结果仅你自己可见，选择你最怀疑的玩家"
              targets={aliveTargets}
              onPick={(t) =>
                onHumanAction(() =>
                  submitSeerPick(sessionId, humanSeat, t),
                )
              }
              disabled={busy}
              humanSeat={humanSeat}
            />
          )}

          {isMyTurn && s.phase === "day_speech" && (
            <div>
              <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>
                💬 轮到你发言（{humanSeat} 号）
              </h3>
              <p
                style={{
                  color: "#8b949e",
                  fontSize: 13,
                  margin: "0 0 10px",
                }}
              >
                你的发言将公开展示给所有玩家，请尽量表现得自然
              </p>
              <textarea
                value={speech}
                onChange={(e) => setSpeech(e.target.value)}
                rows={3}
                placeholder="说点什么…（分析局势、指认嫌疑人、为自己辩护）"
              />
              <div style={{ marginTop: 8, textAlign: "right" }}>
                <button
                  className="primary"
                  disabled={busy || !speech.trim()}
                  onClick={() =>
                    onHumanAction(async () => {
                      const v = await submitSpeech(
                        sessionId,
                        humanSeat,
                        speech.trim(),
                      );
                      setSpeech("");
                      setS(v);
                      return v;
                    })
                  }
                >
                  发送发言
                </button>
              </div>
            </div>
          )}

          {isMyTurn && s.phase === "day_vote" && (
            <ActionPanel
              title="🗳️ 投票放逐"
              subtitle="选择你认为最可疑的玩家进行投票"
              targets={aliveTargets}
              onPick={(t) =>
                onHumanAction(() =>
                  submitVote(sessionId, humanSeat, t),
                )
              }
              disabled={busy}
              humanSeat={humanSeat}
            />
          )}
        </div>
      )}

      {s.error && (
        <div
          className="card"
          style={{ marginTop: 16, borderColor: "#f85149" }}
        >
          <p style={{ color: "#f85149", margin: 0 }}>{s.error}</p>
          <Link href="/" style={{ display: "inline-block", marginTop: 8 }}>
            <button className="primary">返回大厅重新开局</button>
          </Link>
        </div>
      )}

      {/* 全局脉冲动画 */}
      <style jsx global>{`
        @keyframes pulse {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.3;
          }
        }
        .pulse-dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #d29922;
          animation: pulse 1.2s ease-in-out infinite;
        }
      `}</style>
    </main>
  );
}

function ActionPanel({
  title,
  subtitle,
  targets,
  onPick,
  disabled,
  humanSeat,
}: {
  title: string;
  subtitle: string;
  targets: { seat: number }[];
  onPick: (seat: number) => void;
  disabled: boolean;
  humanSeat: number;
}) {
  return (
    <div>
      <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>{title}</h3>
      <p style={{ color: "#8b949e", fontSize: 13, margin: "0 0 12px" }}>
        {subtitle}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {targets.map((p) => (
          <button
            key={p.seat}
            disabled={disabled}
            onClick={() => onPick(p.seat)}
            style={{
              minWidth: 80,
              padding: "8px 16px",
              fontSize: 14,
            }}
          >
            {p.seat} 号
          </button>
        ))}
      </div>
    </div>
  );
}
