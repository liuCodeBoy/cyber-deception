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

/* ─── 常量 ──────────────────────────────────────────────── */

const AVATARS = ["🐺", "🧙", "👨‍🌾", "🧝", "🦊", "🧛", "🏹"];
const PLAYER_NAMES = ["阿尔法", "贝塔", "伽马", "德尔塔", "艾普西龙", "泽塔", "伊塔"];
const SEAT_COLORS = [
  "#ef4444", "#a78bfa", "#64748b", "#22c55e", "#f59e0b", "#ec4899", "#06b6d4",
];

const ROLE_CN: Record<string, string> = {
  werewolf: "狼人",
  seer: "预言家",
  villager: "平民",
};
const ROLE_ICON: Record<string, string> = {
  werewolf: "🐺",
  seer: "🔮",
  villager: "👤",
};
const ROLE_COLOR: Record<string, string> = {
  werewolf: "#ef4444",
  seer: "#a78bfa",
  villager: "#64748b",
};

const PHASE_CN: Record<string, string> = {
  night_wolf: "夜晚 · 狼人行动",
  night_seer: "夜晚 · 预言家查验",
  day_speech: "白天 · 公开讨论",
  day_vote: "白天 · 投票放逐",
  day_resolve: "结算中",
  game_over: "游戏结束",
  setup: "准备中",
};
const PHASE_ICON: Record<string, string> = {
  night_wolf: "🌙",
  night_seer: "🔮",
  day_speech: "☀️",
  day_vote: "🗳️",
  day_resolve: "⚖️",
  game_over: "🏁",
  setup: "⏳",
};

function roleCn(r: string | null): string {
  return r ? ROLE_CN[r] || r : "???";
}
function roleIcon(r: string | null): string {
  return r ? ROLE_ICON[r] || "❓" : "❓";
}
function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
function seatName(seat: number, humanSeat: number): string {
  return seat === humanSeat ? "你" : `${PLAYER_NAMES[seat]}`;
}

/* ─── 主组件 ──────────────────────────────────────────── */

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

  /* ── 加载 / 错误 ── */
  if (loadErr && !s) {
    return (
      <main style={{ padding: 32, maxWidth: 560, margin: "0 auto" }}>
        <div className="card" style={{ textAlign: "center" }}>
          <p style={{ color: "var(--red)", fontSize: 16 }}>{loadErr}</p>
          <Link href="/" style={{ display: "inline-block", marginTop: 16 }}>
            <button className="primary">返回大厅重新开局</button>
          </Link>
        </div>
      </main>
    );
  }

  if (!s) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 48 }} className="animate-float">🐺</div>
          <p style={{ fontSize: 16, color: "var(--text-muted)", marginTop: 16 }}>
            正在进入游戏…
          </p>
        </div>
      </main>
    );
  }

  /* ── 状态计算 ── */
  const isMyTurn = s.waiting?.kind === "human" && s.waiting.seat === humanSeat;
  const aliveTargets = s.players_summary.filter(
    (p) => p.alive && p.seat !== humanSeat,
  );
  const isOver = s.phase === "game_over";
  const isNight = s.phase === "night_wolf" || s.phase === "night_seer";

  return (
    <div style={{ minHeight: "100vh", position: "relative" }}>
      {/* 夜晚蒙版 */}
      {isNight && <div className="night-overlay" />}

      <main
        style={{
          maxWidth: 1120,
          margin: "0 auto",
          padding: "16px 20px 100px",
          position: "relative",
          zIndex: 20,
        }}
      >
        {loadErr && (
          <div
            className="animate-fade"
            style={{
              color: "var(--red)",
              marginBottom: 12,
              padding: 12,
              background: "var(--red-dim)",
              borderRadius: 12,
              fontSize: 14,
              border: "1px solid var(--red)",
            }}
          >
            {loadErr} <Link href="/">返回大厅</Link>
          </div>
        )}

        {/* ═══ 顶部导航 ═══ */}
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
            padding: "12px 0",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 28 }}>🐺</span>
            <div>
              <h1
                style={{
                  fontSize: "1.1rem",
                  margin: 0,
                  fontWeight: 700,
                  background: "linear-gradient(135deg, #f6c843, #ef4444)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Cyber-Deception
              </h1>
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>
                第 {s.day_index} 天
              </span>
            </div>
          </div>
          <Link href="/">
            <button style={{ fontSize: 13, padding: "8px 16px" }}>
              退出对局
            </button>
          </Link>
        </header>

        {/* ═══ 阶段横幅 ═══ */}
        <div
          className="card animate-fade"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 20,
            padding: "16px 24px",
            background: isNight
              ? "linear-gradient(135deg, #0f1729, #1a1040)"
              : isOver
                ? "linear-gradient(135deg, #1a1f2b, #2a1f1f)"
                : "linear-gradient(135deg, #1a1f2b, #1f2a1a)",
            border: isNight
              ? "1px solid #2a3060"
              : "1px solid var(--border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontSize: 32 }}>{PHASE_ICON[s.phase] || "❓"}</span>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>
                {PHASE_CN[s.phase] || s.phase}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                你是{" "}
                <span
                  style={{
                    color: ROLE_COLOR[s.my_role || ""] || "var(--text)",
                    fontWeight: 700,
                  }}
                >
                  {roleIcon(s.my_role)} {roleCn(s.my_role)}
                </span>
                {s.my_faction === "wolf" ? (
                  <span style={{ color: "var(--red)", marginLeft: 6 }}>
                    · 狼人阵营
                  </span>
                ) : (
                  <span style={{ color: "var(--green)", marginLeft: 6 }}>
                    · 好人阵营
                  </span>
                )}
                {s.wolf_mates && s.wolf_mates.length > 0 && (
                  <span style={{ marginLeft: 8, color: "var(--text-dim)" }}>
                    | 狼队友：
                    {s.wolf_mates.map((m) => `${PLAYER_NAMES[m]}`).join("、")}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            {aiThinkingSeat !== null && (
              <div
                style={{
                  color: "var(--gold)",
                  fontSize: 13,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span className="pulse-dot" />
                <span>
                  {AVATARS[aiThinkingSeat]} {PLAYER_NAMES[aiThinkingSeat]}{" "}
                  思考中…
                </span>
              </div>
            )}
            {isMyTurn && !busy && (
              <div
                style={{
                  color: "var(--green)",
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                ✨ 轮到你了！
              </div>
            )}
            {busy && (
              <span style={{ color: "var(--gold)", fontSize: 13 }}>
                处理中…
              </span>
            )}
          </div>
        </div>

        {/* ═══ 桌面：玩家卡牌 ═══ */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: 10,
            marginBottom: 20,
          }}
        >
          {s.players_summary.map((p) => {
            const isMe = p.seat === humanSeat;
            const isThinking = aiThinkingSeat === p.seat;
            const isDead = !p.alive;
            const revealRole = isOver ? p.role : null;

            return (
              <div
                key={p.seat}
                className="animate-fade"
                style={{
                  position: "relative",
                  background: isMe
                    ? "linear-gradient(180deg, #1f6feb22, #1f6feb08)"
                    : isDead
                      ? "var(--bg-deep)"
                      : "var(--bg-card)",
                  border: isThinking
                    ? "2px solid var(--gold)"
                    : isMe
                      ? "2px solid #1f6feb"
                      : isDead
                        ? "1px solid var(--border)"
                        : "1px solid var(--border)",
                  borderRadius: 16,
                  padding: "16px 8px 12px",
                  textAlign: "center",
                  opacity: isDead ? 0.4 : 1,
                  transition: "all .3s ease",
                  boxShadow: isThinking
                    ? "0 0 20px var(--gold-dim)"
                    : isMe
                      ? "0 0 16px #1f6feb22"
                      : "none",
                  animation: isThinking ? "glow-pulse 2s infinite" : "none",
                }}
              >
                {/* Avatar */}
                <div
                  style={{
                    fontSize: 36,
                    marginBottom: 6,
                    filter: isDead ? "grayscale(1)" : "none",
                    transition: "filter .3s",
                  }}
                >
                  {isDead ? "💀" : AVATARS[p.seat]}
                </div>
                {/* Name */}
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: isMe ? "#58a6ff" : "var(--text)",
                    marginBottom: 2,
                  }}
                >
                  {isMe ? "你" : PLAYER_NAMES[p.seat]}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                  {p.seat} 号座位
                </div>
                {/* Role reveal */}
                {revealRole && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      color: ROLE_COLOR[revealRole] || "var(--text)",
                      background: `${ROLE_COLOR[revealRole] || "#fff"}18`,
                      borderRadius: 8,
                      padding: "3px 8px",
                      display: "inline-block",
                    }}
                  >
                    {roleIcon(revealRole)} {roleCn(revealRole)}
                  </div>
                )}
                {/* Status badge */}
                {isDead && (
                  <div
                    style={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      fontSize: 10,
                      color: "var(--red)",
                      fontWeight: 600,
                    }}
                  >
                    出局
                  </div>
                )}
                {isMe && !isDead && (
                  <div
                    style={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      fontSize: 9,
                      background: "#1f6feb",
                      color: "#fff",
                      padding: "2px 6px",
                      borderRadius: 6,
                      fontWeight: 600,
                    }}
                  >
                    ME
                  </div>
                )}
                {/* Thinking indicator */}
                {isThinking && (
                  <div
                    style={{
                      position: "absolute",
                      top: -6,
                      left: "50%",
                      transform: "translateX(-50%)",
                      background: "var(--gold)",
                      color: "#000",
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 8,
                      whiteSpace: "nowrap",
                    }}
                  >
                    思考中…
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ═══ 游戏结束面板 ═══ */}
        {isOver && (
          <div
            className="card card-glow animate-slide"
            style={{ marginBottom: 20, textAlign: "center", padding: 32 }}
          >
            <div style={{ fontSize: 56, marginBottom: 12 }}>
              {s.winner === "wolf" ? "🐺" : "🎉"}
            </div>
            <h2
              style={{
                margin: "0 0 8px",
                fontSize: "1.6rem",
                fontWeight: 900,
                color:
                  s.winner === "wolf" ? "var(--red)" : "var(--green)",
              }}
            >
              {s.winner === "wolf" ? "狼人阵营获胜" : "好人阵营获胜"}
            </h2>
            <p style={{ color: "var(--text-muted)", margin: "0 0 20px" }}>
              {s.winner === "wolf"
                ? "狼人成功隐藏了自己，好人未能识破欺骗。"
                : "好人齐心协力，将所有狼人放逐出局！"}
            </p>
            <Link href="/" style={{ display: "inline-block" }}>
              <button
                className="primary"
                style={{ padding: "14px 40px", fontSize: 16 }}
              >
                再来一局
              </button>
            </Link>
          </div>
        )}

        {/* ═══ 主内容区：时间线 + 侧栏 ═══ */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 340px",
            gap: 16,
          }}
        >
          {/* ── 公开信息时间线 ── */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 10,
              }}
            >
              <span style={{ fontSize: 18 }}>📜</span>
              <h3
                style={{
                  fontSize: 15,
                  margin: 0,
                  color: "var(--text-muted)",
                  fontWeight: 600,
                }}
              >
                公开信息
              </h3>
            </div>
            <div
              ref={timelineRef}
              className="card"
              style={{ maxHeight: 520, overflowY: "auto", padding: 0 }}
            >
              {s.public_events.length === 0 && (
                <div
                  style={{
                    padding: 40,
                    textAlign: "center",
                    color: "var(--text-dim)",
                  }}
                >
                  <div style={{ fontSize: 32, marginBottom: 8 }}>🌙</div>
                  <div style={{ fontSize: 13 }}>夜幕降临，等待天亮…</div>
                </div>
              )}
              {s.public_events.map((ev, i) => {
                const meta = (ev.meta || {}) as Record<string, unknown>;

                /* ── 发言 ── */
                if (ev.kind === "speech") {
                  const sp = meta.speaker as number | undefined;
                  const isHuman = sp === humanSeat;
                  return (
                    <div
                      key={i}
                      className="animate-fade"
                      style={{
                        padding: "14px 18px",
                        borderBottom:
                          i < s.public_events.length - 1
                            ? "1px solid var(--border)"
                            : "none",
                        background: isHuman
                          ? "linear-gradient(90deg, #1f6feb08, transparent)"
                          : "transparent",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          marginBottom: 8,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 24,
                            width: 36,
                            height: 36,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: `${SEAT_COLORS[sp ?? 0]}18`,
                            borderRadius: 10,
                            flexShrink: 0,
                          }}
                        >
                          {typeof sp === "number" ? AVATARS[sp] : "❓"}
                        </span>
                        <div style={{ flex: 1 }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: isHuman
                                ? "#58a6ff"
                                : SEAT_COLORS[sp ?? 0],
                            }}
                          >
                            {typeof sp === "number"
                              ? seatName(sp, humanSeat)
                              : "???"}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              color: "var(--text-dim)",
                              marginLeft: 6,
                            }}
                          >
                            {typeof sp === "number" ? sp : "?"} 号 · 第{" "}
                            {ev.day} 天
                          </span>
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 14,
                          lineHeight: 1.8,
                          padding: "10px 14px",
                          background: isHuman
                            ? "var(--blue-dim)"
                            : "var(--bg-deep)",
                          borderRadius: 12,
                          borderLeft: `3px solid ${isHuman ? "var(--blue)" : SEAT_COLORS[sp ?? 0] + "66"}`,
                          color: "var(--text)",
                        }}
                      >
                        {ev.text}
                      </div>
                    </div>
                  );
                }

                /* ── 投票 ── */
                if (ev.kind === "vote_cast") {
                  const voter = meta.voter as number | undefined;
                  const target = meta.target as number | undefined;
                  const isHumanVote = voter === humanSeat;
                  return (
                    <div
                      key={i}
                      className="animate-fade"
                      style={{
                        padding: "10px 18px",
                        borderBottom:
                          i < s.public_events.length - 1
                            ? "1px solid var(--border)"
                            : "none",
                        background: isHumanVote
                          ? "var(--purple-dim)"
                          : "var(--bg-deep)",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <span style={{ fontSize: 20 }}>
                        {typeof voter === "number" ? AVATARS[voter] : "❓"}
                      </span>
                      <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                        <strong
                          style={{
                            color: isHumanVote
                              ? "#58a6ff"
                              : SEAT_COLORS[voter ?? 0],
                          }}
                        >
                          {typeof voter === "number"
                            ? seatName(voter, humanSeat)
                            : "?"}
                        </strong>{" "}
                        投票放逐{" "}
                        <strong style={{ color: "var(--red)" }}>
                          {typeof target === "number"
                            ? `${seatName(target, humanSeat)}（${target}号）`
                            : "?"}
                        </strong>
                      </div>
                    </div>
                  );
                }

                /* ── 系统消息 ── */
                return (
                  <div
                    key={i}
                    className="animate-fade"
                    style={{
                      padding: "12px 18px",
                      borderBottom:
                        i < s.public_events.length - 1
                          ? "1px solid var(--border)"
                          : "none",
                      background:
                        "linear-gradient(90deg, var(--bg-deep), transparent)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 13,
                        color: "var(--gold)",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span>⚡</span>
                      <span>{ev.text}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── 右侧栏 ── */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* AI 内心独白 */}
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 10,
                }}
              >
                <span style={{ fontSize: 18 }}>🧠</span>
                <h3
                  style={{
                    fontSize: 15,
                    margin: 0,
                    color: "var(--text-muted)",
                    fontWeight: 600,
                  }}
                >
                  AI 内心独白
                </h3>
              </div>
              <div
                className="card"
                style={{
                  maxHeight: 340,
                  overflowY: "auto",
                  padding: 14,
                }}
              >
                {Object.keys(s.inner_monologues).length === 0 && (
                  <p
                    style={{
                      color: "var(--text-dim)",
                      textAlign: "center",
                      fontSize: 13,
                      padding: "20px 0",
                    }}
                  >
                    AI 行动后将显示其内心想法
                  </p>
                )}
                {Object.entries(s.inner_monologues).map(([seat, lines]) => (
                  <div key={seat} style={{ marginBottom: 14 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ fontSize: 20 }}>
                        {AVATARS[Number(seat)]}
                      </span>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: SEAT_COLORS[Number(seat)],
                        }}
                      >
                        {PLAYER_NAMES[Number(seat)]}
                      </span>
                      {aiThinkingSeat === Number(seat) && (
                        <span className="pulse-dot" />
                      )}
                    </div>
                    {lines.map((line, li) => (
                      <div
                        key={li}
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          padding: "8px 12px",
                          background: "var(--bg-deep)",
                          borderRadius: 10,
                          marginBottom: 4,
                          fontStyle: "italic",
                          lineHeight: 1.7,
                          borderLeft: `2px solid ${SEAT_COLORS[Number(seat)]}44`,
                        }}
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* 查验记录 */}
            {s.seer_checks && s.seer_checks.length > 0 && (
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <span style={{ fontSize: 18 }}>🔮</span>
                  <h3
                    style={{
                      fontSize: 15,
                      margin: 0,
                      color: "var(--purple)",
                      fontWeight: 600,
                    }}
                  >
                    查验记录
                  </h3>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  {s.seer_checks.map((c, ci) => (
                    <div
                      key={ci}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 0",
                        borderBottom:
                          ci < s.seer_checks!.length - 1
                            ? "1px solid var(--border)"
                            : "none",
                      }}
                    >
                      <span style={{ fontSize: 20 }}>
                        {AVATARS[c.target_seat]}
                      </span>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                          {PLAYER_NAMES[c.target_seat]}（{c.target_seat}号）
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: c.is_wolf
                              ? "var(--red)"
                              : "var(--green)",
                          }}
                        >
                          {c.is_wolf ? "🐺 狼人" : "👤 好人"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ═══ 操作面板 ═══ */}
        {!isOver && !s.error && (
          <div
            className="card card-glow"
            style={{
              marginTop: 20,
              padding: 24,
            }}
          >
            {!isMyTurn && aiThinkingSeat === null && !busy && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  padding: "8px 0",
                }}
              >
                <span style={{ color: "var(--text-dim)", fontSize: 14 }}>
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
                  justifyContent: "center",
                  gap: 10,
                  padding: "8px 0",
                  color: "var(--gold)",
                  fontSize: 14,
                }}
              >
                <span style={{ fontSize: 28 }}>
                  {AVATARS[aiThinkingSeat]}
                </span>
                <span>
                  <strong>{PLAYER_NAMES[aiThinkingSeat]}</strong> 正在思考…
                </span>
                <span className="pulse-dot" />
              </div>
            )}

            {isMyTurn && s.phase === "night_wolf" && (
              <TargetPanel
                icon="🐺"
                title="选择刀杀目标"
                subtitle="与狼队友选择同一目标才能成功击杀"
                targets={aliveTargets}
                onPick={(t) =>
                  onHumanAction(() =>
                    submitWolfPick(sessionId, humanSeat, t),
                  )
                }
                disabled={busy}
                humanSeat={humanSeat}
                variant="wolf"
              />
            )}

            {isMyTurn && s.phase === "night_seer" && (
              <TargetPanel
                icon="🔮"
                title="选择查验目标"
                subtitle="查验结果仅你自己可见"
                targets={aliveTargets}
                onPick={(t) =>
                  onHumanAction(() =>
                    submitSeerPick(sessionId, humanSeat, t),
                  )
                }
                disabled={busy}
                humanSeat={humanSeat}
                variant="seer"
              />
            )}

            {isMyTurn && s.phase === "day_speech" && (
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <span style={{ fontSize: 28 }}>💬</span>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>
                      轮到你发言
                    </div>
                    <div
                      style={{ fontSize: 12, color: "var(--text-muted)" }}
                    >
                      你的发言将公开展示给所有玩家
                    </div>
                  </div>
                </div>
                <textarea
                  value={speech}
                  onChange={(e) => setSpeech(e.target.value)}
                  rows={3}
                  placeholder="分析局势、指认嫌疑人、为自己辩护…"
                  style={{ borderRadius: 14, padding: 14 }}
                />
                <div style={{ marginTop: 10, textAlign: "right" }}>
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
                    style={{ padding: "12px 32px", fontSize: 15 }}
                  >
                    发送发言
                  </button>
                </div>
              </div>
            )}

            {isMyTurn && s.phase === "day_vote" && (
              <TargetPanel
                icon="🗳️"
                title="投票放逐"
                subtitle="选择你认为最可疑的玩家"
                targets={aliveTargets}
                onPick={(t) =>
                  onHumanAction(() =>
                    submitVote(sessionId, humanSeat, t),
                  )
                }
                disabled={busy}
                humanSeat={humanSeat}
                variant="vote"
              />
            )}
          </div>
        )}

        {s.error && (
          <div
            className="card animate-fade"
            style={{
              marginTop: 20,
              borderColor: "var(--red)",
              background: "var(--red-dim)",
              textAlign: "center",
              padding: 24,
            }}
          >
            <p
              style={{ color: "var(--red)", margin: "0 0 12px", fontSize: 14 }}
            >
              {s.error}
            </p>
            <Link href="/">
              <button className="primary">返回大厅重新开局</button>
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

/* ─── 目标选择面板 ─── */

function TargetPanel({
  icon,
  title,
  subtitle,
  targets,
  onPick,
  disabled,
  humanSeat,
  variant,
}: {
  icon: string;
  title: string;
  subtitle: string;
  targets: { seat: number }[];
  onPick: (seat: number) => void;
  disabled: boolean;
  humanSeat: number;
  variant: "wolf" | "seer" | "vote";
}) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 14,
        }}
      >
        <span style={{ fontSize: 28 }}>{icon}</span>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {subtitle}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))",
          gap: 10,
        }}
      >
        {targets.map((p) => (
          <button
            key={p.seat}
            className={`game-btn ${variant}`}
            disabled={disabled}
            onClick={() => onPick(p.seat)}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              padding: "14px 12px",
            }}
          >
            <span style={{ fontSize: 28 }}>{AVATARS[p.seat]}</span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {PLAYER_NAMES[p.seat]}
            </span>
            <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
              {p.seat} 号
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
