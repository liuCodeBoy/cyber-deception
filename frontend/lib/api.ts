const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export type SessionView = {
  session_id: string;
  phase: string;
  day_index: number;
  human_seat: number;
  public_events: { kind: string; day: number; text: string; meta?: Record<string, unknown> }[];
  players_summary: { seat: number; role: string | null; is_human: boolean; alive: boolean }[];
  my_role: string | null;
  my_faction: string | null;
  wolf_mates: number[] | null;
  seer_checks: { seer_seat: number; target_seat: number; is_wolf: boolean }[] | null;
  inner_monologues: Record<string, string[]>;
  waiting: { kind: string; seat: number } | null;
  winner: string | null;
  role_reveal: { seat: number; role: string | null; is_human: boolean; alive: boolean }[] | null;
  vote_ballots: Record<string, number>;
  vote_order: number[];
  error: string | null;
};

/** 对局只在服务端内存中，重启/热重载后失效 */
export class SessionExpiredError extends Error {
  constructor() {
    super(
      "对局已失效：后端重启或会话过期。请返回大厅重新开局。（开发时尽量少用 --reload 或改代码触发重载）",
    );
    this.name = "SessionExpiredError";
  }
}

async function readSessionResponse(r: Response): Promise<SessionView> {
  if (r.status === 404) {
    throw new SessionExpiredError();
  }
  if (!r.ok) {
    const t = await r.text();
    throw new Error(t || `HTTP ${r.status}`);
  }
  return r.json() as Promise<SessionView>;
}

export async function createSession(body: {
  human_seat: number;
  seed?: number | null;
  mock_llm?: boolean;
}): Promise<SessionView> {
  const r = await fetch(`${API_BASE}/api/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      human_seat: body.human_seat,
      seed: body.seed ?? null,
      mock_llm: body.mock_llm ?? false,
    }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function getSession(sessionId: string, humanSeat: number): Promise<SessionView> {
  const r = await fetch(
    `${API_BASE}/api/sessions/${sessionId}?human_seat=${humanSeat}`,
    { cache: "no-store" },
  );
  return readSessionResponse(r);
}

export async function stepSession(sessionId: string, humanSeat: number): Promise<SessionView> {
  const r = await fetch(`${API_BASE}/api/sessions/${sessionId}/step`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ human_seat: humanSeat }),
  });
  return readSessionResponse(r);
}

export async function submitSpeech(
  sessionId: string,
  humanSeat: number,
  text: string,
): Promise<SessionView> {
  const r = await fetch(`${API_BASE}/api/sessions/${sessionId}/action/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ human_seat: humanSeat, text }),
  });
  return readSessionResponse(r);
}

export async function submitWolfPick(
  sessionId: string,
  humanSeat: number,
  targetSeat: number,
): Promise<SessionView> {
  const r = await fetch(`${API_BASE}/api/sessions/${sessionId}/action/wolf_pick`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ human_seat: humanSeat, target_seat: targetSeat }),
  });
  return readSessionResponse(r);
}

export async function submitSeerPick(
  sessionId: string,
  humanSeat: number,
  targetSeat: number,
): Promise<SessionView> {
  const r = await fetch(`${API_BASE}/api/sessions/${sessionId}/action/seer_pick`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ human_seat: humanSeat, target_seat: targetSeat }),
  });
  return readSessionResponse(r);
}

export async function submitVote(
  sessionId: string,
  humanSeat: number,
  targetSeat: number,
): Promise<SessionView> {
  const r = await fetch(`${API_BASE}/api/sessions/${sessionId}/action/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ human_seat: humanSeat, target_seat: targetSeat }),
  });
  return readSessionResponse(r);
}
