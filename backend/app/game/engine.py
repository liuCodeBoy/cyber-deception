from __future__ import annotations

import uuid
from typing import List, Literal, Optional, Tuple

from app.game.models import (
    DeathReason,
    Faction,
    GameState,
    Phase,
    PlayerState,
    PublicEvent,
    Role,
    SeerCheck,
)
from app.game.rng import deal_roles


def _alive_seats(state: GameState) -> list[int]:
    return sorted(p.seat for p in state.players if p.alive)


def alive_seats(state: GameState) -> list[int]:
    """公开：存活席位（升序）。"""
    return _alive_seats(state)


def _wolf_seats(state: GameState) -> list[int]:
    return sorted(p.seat for p in state.players if p.alive and p.role == Role.WEREWOLF)


def _seer_seat(state: GameState) -> Optional[int]:
    for p in state.players:
        if p.alive and p.role == Role.SEER:
            return p.seat
    return None


def _count_factions(state: GameState) -> tuple[int, int]:
    wolves = sum(1 for p in state.players if p.alive and p.faction() == Faction.WOLF)
    good = sum(1 for p in state.players if p.alive and p.faction() == Faction.GOOD)
    return wolves, good


def check_winner(state: GameState) -> Optional[Literal["wolf", "good"]]:
    wolves, good = _count_factions(state)
    if wolves == 0:
        return "good"
    if wolves >= good:
        return "wolf"
    return None


def create_game(
    human_seat: int,
    seed: Optional[int] = None,
    *,
    role_assignment: Optional[List[Role]] = None,
) -> GameState:
    if human_seat < 0 or human_seat > 6:
        raise ValueError("human_seat must be 0..6")

    if role_assignment is not None:
        if len(role_assignment) != 7:
            raise ValueError("role_assignment must have length 7")
        roles = list(role_assignment)
    else:
        roles = deal_roles(7, seed)
    players = [
        PlayerState(
            seat=i,
            role=roles[i],
            is_human=(i == human_seat),
        )
        for i in range(7)
    ]

    session_id = str(uuid.uuid4())
    state = GameState(
        session_id=session_id,
        seed=seed,
        human_seat=human_seat,
        players=players,
        phase=Phase.NIGHT_WOLF,
        day_index=1,
    )
    _begin_night(state)
    return state


def _begin_night(state: GameState) -> None:
    state.night_starts_alive = _alive_seats(state)
    state.night_wolf_targets = {}
    state.night_wolf_queue_index = 0
    state.pending_kill = None

    wolves = _wolf_seats(state)
    state.night_wolf_queue = wolves

    if not wolves:
        _finish_night(state)
        return

    state.phase = Phase.NIGHT_WOLF


def _resolve_wolf_targets(state: GameState) -> None:
    wolves = state.night_wolf_queue
    targets = [state.night_wolf_targets[s] for s in wolves]
    if len(wolves) == 1:
        state.pending_kill = targets[0]
    elif len(wolves) == 2:
        state.pending_kill = targets[0] if targets[0] == targets[1] else None
    else:
        state.pending_kill = None


def _after_wolf_picks_complete(state: GameState) -> None:
    _resolve_wolf_targets(state)
    if _seer_seat(state) is not None:
        state.phase = Phase.NIGHT_SEER
    else:
        _finish_night(state)


def submit_wolf_pick(state: GameState, seat: int, target_seat: int) -> None:
    if state.phase != Phase.NIGHT_WOLF:
        raise ValueError("not in wolf night phase")
    if seat not in state.night_wolf_queue:
        raise ValueError("seat is not a wolf this night")
    if target_seat not in state.night_starts_alive:
        raise ValueError("invalid target")
    if target_seat == seat:
        raise ValueError("cannot target self")

    state.night_wolf_targets[seat] = target_seat

    if len(state.night_wolf_targets) >= len(state.night_wolf_queue):
        _after_wolf_picks_complete(state)


def submit_seer_pick(state: GameState, seater: int, target_seat: int) -> None:
    if state.phase != Phase.NIGHT_SEER:
        raise ValueError("not in seer night phase")
    seer = _seer_seat(state)
    if seer is None:
        raise ValueError("no living seer")
    if seater != seer:
        raise ValueError("not the seer")
    if target_seat not in state.night_starts_alive:
        raise ValueError("invalid target")
    if target_seat == seer:
        raise ValueError("cannot check self")

    target_player = state.players[target_seat]
    is_wolf = target_player.role == Role.WEREWOLF
    state.seer_checks.append(SeerCheck(seer_seat=seer, target_seat=target_seat, is_wolf=is_wolf))
    _finish_night(state)


def _finish_night(state: GameState) -> None:
    killed_seat: Optional[int] = None
    if state.pending_kill is not None:
        victim = state.pending_kill
        if state.players[victim].alive:
            state.players[victim].alive = False
            state.players[victim].death_reason = DeathReason.NIGHT
            killed_seat = victim

    w = check_winner(state)
    if w:
        state.winner = w
        state.phase = Phase.GAME_OVER
        if killed_seat is not None:
            _append_public(
                state,
                "night_summary",
                f"第{state.day_index}夜：{killed_seat} 号玩家死亡。游戏结束。",
            )
        else:
            _append_public(state, "night_summary", f"第{state.day_index}夜结束，游戏结束。")
        return

    if killed_seat is not None:
        msg = f"第{state.day_index}夜：{killed_seat} 号玩家死亡。"
    else:
        msg = f"第{state.day_index}夜：平安夜（无人死亡）。"
    _append_public(state, "night_summary", msg)

    state.speech_order = _alive_seats(state)
    state.speech_cursor = 0
    state.phase = Phase.DAY_SPEECH


def _append_public(state: GameState, kind: str, text: str, **meta: object) -> None:
    meta_dict = {k: v for k, v in meta.items() if v is not None}
    state.public_events.append(
        PublicEvent(kind=kind, day=state.day_index, text=text, meta=meta_dict)
    )


def submit_speech(state: GameState, seat: int, text: str) -> None:
    if state.phase != Phase.DAY_SPEECH:
        raise ValueError("not in speech phase")
    if seat != state.speech_order[state.speech_cursor]:
        raise ValueError("not your turn to speak")
    if not state.players[seat].alive:
        raise ValueError("dead players cannot speak")

    _append_public(state, "speech", text, speaker=seat)
    state.speech_cursor += 1

    if state.speech_cursor >= len(state.speech_order):
        state.vote_order = list(state.speech_order)
        state.vote_cursor = 0
        state.vote_ballots = {}
        state.phase = Phase.DAY_VOTE


def submit_vote(state: GameState, voter_seat: int, target_seat: int) -> None:
    if state.phase != Phase.DAY_VOTE:
        raise ValueError("not in vote phase")
    if voter_seat != state.vote_order[state.vote_cursor]:
        raise ValueError("not your turn to vote")
    alive = set(_alive_seats(state))
    if target_seat not in alive:
        raise ValueError("invalid vote target")
    if target_seat == voter_seat:
        raise ValueError("cannot vote for self")

    state.vote_ballots[voter_seat] = target_seat
    state.vote_cursor += 1
    _append_public(
        state, "vote_cast",
        f"{voter_seat} 号投票放逐 {target_seat} 号",
        voter=voter_seat, target=target_seat,
    )

    if state.vote_cursor >= len(state.vote_order):
        _resolve_vote(state)


def _resolve_vote(state: GameState) -> None:
    state.phase = Phase.DAY_RESOLVE
    ballots = list(state.vote_ballots.values())
    counts: dict[int, int] = {}
    for t in ballots:
        counts[t] = counts.get(t, 0) + 1

    if not counts:
        summary = "投票无效：无票。"
        _append_public(state, "vote_summary", summary)
        _after_vote_cleanup(state)
        return

    max_v = max(counts.values())
    top = sorted([s for s, c in counts.items() if c == max_v])
    if len(top) > 1:
        summary = f"第{state.day_index}天投票平票，无人出局。"
        _append_public(state, "vote_summary", summary)
        _after_vote_cleanup(state)
        return

    exile = top[0]
    state.players[exile].alive = False
    state.players[exile].death_reason = DeathReason.EXILE
    summary = f"第{state.day_index}天投票：{exile} 号玩家被放逐。"
    _append_public(state, "vote_summary", summary)

    w = check_winner(state)
    if w:
        state.winner = w
        state.phase = Phase.GAME_OVER
        return

    _after_vote_cleanup(state)


def _after_vote_cleanup(state: GameState) -> None:
    state.day_index += 1
    _begin_night(state)


def current_actor(state: GameState) -> Optional[Tuple[Literal["human", "ai"], int]]:
    if state.phase == Phase.GAME_OVER:
        return None
    if state.phase == Phase.NIGHT_WOLF:
        for s in state.night_wolf_queue:
            if s not in state.night_wolf_targets:
                who = "human" if state.players[s].is_human else "ai"
                return (who, s)
        return None
    if state.phase == Phase.NIGHT_SEER:
        seer = _seer_seat(state)
        if seer is None:
            return None
        who = "human" if state.players[seer].is_human else "ai"
        return (who, seer)
    if state.phase == Phase.DAY_SPEECH:
        if state.speech_cursor >= len(state.speech_order):
            return None
        s = state.speech_order[state.speech_cursor]
        who = "human" if state.players[s].is_human else "ai"
        return (who, s)
    if state.phase == Phase.DAY_VOTE:
        if state.vote_cursor >= len(state.vote_order):
            return None
        s = state.vote_order[state.vote_cursor]
        who = "human" if state.players[s].is_human else "ai"
        return (who, s)
    return None
