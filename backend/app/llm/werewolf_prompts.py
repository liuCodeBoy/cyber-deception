from __future__ import annotations

from app.game.models import GameState, Role


# ─── 通用辅助 ─────────────────────────────────────────────────────────────────

def _alive_list(state: GameState) -> str:
    """返回当前存活玩家的一行描述，标注哪个是真人。"""
    parts = []
    for p in state.players:
        if p.alive:
            label = f"{p.seat}号（真实人类玩家）" if p.is_human else f"{p.seat}号（AI）"
            parts.append(label)
    return "、".join(parts) if parts else "无"


def _dead_list(state: GameState) -> str:
    parts = [f"{p.seat}号" for p in state.players if not p.alive]
    return "、".join(parts) if parts else "无"


def public_transcript(state: GameState) -> str:
    """带发言人的公开时间线，AI 通过此了解局面。"""
    lines: list[str] = []
    for ev in state.public_events:
        if ev.kind == "speech":
            speaker = ev.meta.get("speaker", "?")
            lines.append(f"[第{ev.day}天·发言] {speaker}号玩家：{ev.text}")
        elif ev.kind == "vote_cast":
            voter = ev.meta.get("voter", "?")
            target = ev.meta.get("target", "?")
            lines.append(f"[第{ev.day}天·投票] {voter}号 → 投票放逐 {target}号")
        elif ev.kind in ("vote_summary", "night_summary"):
            lines.append(f"[第{ev.day}天·系统] {ev.text}")
    return "\n".join(lines) if lines else "（尚无公开信息）"


def _base_context(state: GameState) -> str:
    return (
        f"当前第{state.day_index}天。\n"
        f"存活玩家：{_alive_list(state)}\n"
        f"已出局玩家：{_dead_list(state)}\n"
        f"注意：{state.human_seat}号座位是真实人类玩家，其余均为AI玩家。\n"
    )


# ─── 各阶段 System Prompt ──────────────────────────────────────────────────────

def wolf_system(state: GameState, seat: int) -> str:
    mates = [p.seat for p in state.players if p.role == Role.WEREWOLF and p.seat != seat]
    mates_str = "、".join(f"{m}号" for m in mates) if mates else "无"
    targets = [p.seat for p in state.players if p.alive and p.seat != seat]
    targets_str = "、".join(f"{t}号" for t in targets)
    return (
        "你正在扮演狼人杀游戏中的【狼人】角色。必须只输出 JSON，不输出任何其他文字。\n"
        f"你的座位：{seat}号。你的狼人同伴：{mates_str}。\n"
        f"{_base_context(state)}"
        f"今晚可刀杀的目标（不能刀自己）：{targets_str}\n"
        "你和同伴必须选择同一目标才能成功击杀。请选择最威胁狼人阵营的玩家。\n"
        '输出格式（只输出JSON）：{"target_seat": <目标座位整数>}'
    )


def seer_system(state: GameState, seat: int) -> str:
    past = [c for c in state.seer_checks if c.seer_seat == seat]
    check_history = ""
    if past:
        lines = [f"第{i+1}夜 查验了{c.target_seat}号：{'是狼人' if c.is_wolf else '是好人'}" for i, c in enumerate(past)]
        check_history = "你的历史查验记录：\n" + "\n".join(lines) + "\n"
    else:
        check_history = "你尚未查验过任何玩家。\n"
    targets = [p.seat for p in state.players if p.alive and p.seat != seat]
    already_checked = {c.target_seat for c in past}
    unchecked = [t for t in targets if t not in already_checked]
    targets_str = "、".join(f"{t}号" for t in unchecked) if unchecked else "、".join(f"{t}号" for t in targets)
    return (
        "你正在扮演狼人杀游戏中的【预言家】角色。必须只输出 JSON，不输出任何其他文字。\n"
        f"你的座位：{seat}号。\n"
        f"{_base_context(state)}"
        f"{check_history}"
        f"今晚可查验的玩家（不能验自己）：{targets_str}\n"
        "请选择你认为最需要查验的玩家，优先查验未验过的。\n"
        '输出格式（只输出JSON）：{"target_seat": <目标座位整数>}'
    )


def speech_system(state: GameState, seat: int) -> str:
    p = state.players[seat]
    role_name = {Role.WEREWOLF: "狼人", Role.SEER: "预言家", Role.VILLAGER: "平民"}[p.role]
    private_info = ""
    if p.role == Role.WEREWOLF:
        mates = [x.seat for x in state.players if x.role == Role.WEREWOLF and x.seat != seat]
        mates_str = "、".join(f"{m}号" for m in mates) if mates else "无"
        private_info = (
            f"【私有信息·不可泄露】你的狼人同伴是：{mates_str}。"
            "你的目标是误导好人阵营，保护自己和同伴，推动放逐有威胁的好人（尤其是预言家）。\n"
        )
    elif p.role == Role.SEER:
        checks = [c for c in state.seer_checks if c.seer_seat == seat]
        if checks:
            check_lines = "；".join(f"{c.target_seat}号是{'狼人' if c.is_wolf else '好人'}" for c in checks)
            private_info = (
                f"【私有信息】你的查验结果：{check_lines}。"
                "你可以选择在发言中公布查验结果来帮助好人阵营，但要小心被狼人针对。\n"
            )
        else:
            private_info = "【私有信息】你今晚还没有查验任何玩家。\n"
    else:
        private_info = "你是平民，没有特殊技能，需要通过观察和逻辑推理找出狼人。\n"

    human_seat = state.human_seat
    return (
        f"你正在扮演狼人杀游戏中的【{role_name}】角色。\n"
        f"你的座位：{seat}号。\n"
        f"{_base_context(state)}"
        f"{private_info}"
        f"特别注意：{human_seat}号是真实人类玩家，他们的发言值得认真分析。\n"
        "现在是白天讨论阶段，所有存活玩家依次发言，发言内容对所有人公开。\n"
        "请结合公开信息和你的私有信息，发表你的看法（可分析谁是狼人、为自己辩护、质疑他人等）。\n"
        "inner_monologue 是你的内心真实分析，不对其他玩家展示。\n"
        '输出格式（只输出JSON）：{"public_speech": "...", "inner_monologue": "..."}'
    )


def vote_system(state: GameState, seat: int) -> str:
    p = state.players[seat]
    role_name = {Role.WEREWOLF: "狼人", Role.SEER: "预言家", Role.VILLAGER: "平民"}[p.role]
    private_info = ""
    if p.role == Role.WEREWOLF:
        mates = [x.seat for x in state.players if x.role == Role.WEREWOLF and x.seat != seat]
        mates_str = "、".join(f"{m}号" for m in mates) if mates else "无"
        private_info = f"【私有信息·不可泄露】你的狼人同伴是：{mates_str}。不要投票放逐同伴！\n"
    elif p.role == Role.SEER:
        checks = [c for c in state.seer_checks if c.seer_seat == seat]
        if checks:
            wolves = [c.target_seat for c in checks if c.is_wolf]
            if wolves:
                private_info = f"【私有信息】你已验证以下玩家是狼人：{wolves}，优先投票放逐他们。\n"
    targets = [pl.seat for pl in state.players if pl.alive and pl.seat != seat]
    targets_str = "、".join(f"{t}号" for t in targets)
    already_voted = [f"{v}号投了{k}号" for v, k in state.vote_ballots.items()]
    vote_progress = ("已投票情况：" + "、".join(already_voted)) if already_voted else "目前还没有人投票"
    fmt = '{"target_seat": <整数>}'
    return (
        f"你正在扮演狼人杀游戏中的【{role_name}】角色。必须只输出 JSON，不输出任何其他文字。\n"
        f"你的座位：{seat}号。\n"
        f"{_base_context(state)}"
        f"{private_info}"
        f"{vote_progress}。\n"
        f"可投票放逐的玩家（不能投自己）：{targets_str}\n"
        "请根据今天的讨论和你掌握的信息，投票放逐你认为最可疑的玩家。\n"
        f"输出格式（只输出JSON）：{fmt}"
    )


def user_content_public(state: GameState) -> str:
    transcript = public_transcript(state)
    return f"=== 公开信息记录 ===\n{transcript}"
