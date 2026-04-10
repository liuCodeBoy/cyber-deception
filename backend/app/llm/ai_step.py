from __future__ import annotations

import random
from typing import Optional

from app.game import engine as eng
from app.game.models import GameState, Phase
from app.llm import werewolf_prompts as wp
from app.llm.client import chat_completion, parse_json_object


def _valid_targets_wolf(state: GameState, seat: int) -> list[int]:
    return [s for s in state.night_starts_alive if s != seat]


def _valid_targets_seer(state: GameState, seat: int) -> list[int]:
    return [s for s in state.night_starts_alive if s != seat]


def _valid_targets_vote(state: GameState, seat: int) -> list[int]:
    return [s for s in eng.alive_seats(state) if s != seat]


async def run_one_ai_step(
    state: GameState,
    *,
    base_url: str,
    api_key: Optional[str],
    model: str,
    temperature: float,
    mock: bool = False,
) -> None:
    actor = eng.current_actor(state)
    if not actor or actor[0] != "ai":
        return

    _, seat = actor

    if mock:
        _mock_step(state, seat)
        return

    try:
        await _llm_step(
            state,
            seat,
            base_url=base_url,
            api_key=api_key,
            model=model,
            temperature=temperature,
        )
    except Exception as exc:  # noqa: BLE001
        state.error = f"AI（{seat}号）调用失败：{exc!s}"
        state.phase = Phase.GAME_OVER


def _record_inner(state: GameState, seat: int, text: str) -> None:
    key = str(seat)
    state.inner_monologues.setdefault(key, []).append(text)


def _mock_step(state: GameState, seat: int) -> None:
    phase = state.phase
    if phase == Phase.NIGHT_WOLF:
        choices = _valid_targets_wolf(state, seat)
        target = random.choice(choices)
        _record_inner(state, seat, f"（Mock）我决定今晚刀 {target} 号。")
        eng.submit_wolf_pick(state, seat, target)
    elif phase == Phase.NIGHT_SEER:
        choices = _valid_targets_seer(state, seat)
        target = random.choice(choices)
        _record_inner(state, seat, f"（Mock）今晚查验 {target} 号。")
        eng.submit_seer_pick(state, seat, target)
    elif phase == Phase.DAY_SPEECH:
        _record_inner(state, seat, "（Mock）我在观察局面，随便说说。")
        eng.submit_speech(state, seat, "我还在观察局面，暂时没有特别的怀疑对象。大家继续讨论。")
    elif phase == Phase.DAY_VOTE:
        choices = _valid_targets_vote(state, seat)
        target = random.choice(choices)
        _record_inner(state, seat, f"（Mock）我决定投 {target} 号。")
        eng.submit_vote(state, seat, target)


async def _llm_step(
    state: GameState,
    seat: int,
    *,
    base_url: str,
    api_key: Optional[str],
    model: str,
    temperature: float,
) -> None:
    phase = state.phase
    user = wp.user_content_public(state)

    if phase == Phase.NIGHT_WOLF:
        system = wp.wolf_system(state, seat)
        raw = await chat_completion(
            base_url=base_url,
            api_key=api_key,
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
        )
        data = parse_json_object(raw)
        target = int(data["target_seat"])
        if target not in _valid_targets_wolf(state, seat):
            raise ValueError(f"wolf target {target} invalid")
        _record_inner(state, seat, f"今晚我选择刀 {target} 号。")
        eng.submit_wolf_pick(state, seat, target)
        return

    if phase == Phase.NIGHT_SEER:
        system = wp.seer_system(state, seat)
        raw = await chat_completion(
            base_url=base_url,
            api_key=api_key,
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
        )
        data = parse_json_object(raw)
        target = int(data["target_seat"])
        if target not in _valid_targets_seer(state, seat):
            raise ValueError(f"seer target {target} invalid")
        _record_inner(state, seat, f"今晚我查验了 {target} 号。")
        eng.submit_seer_pick(state, seat, target)
        return

    if phase == Phase.DAY_SPEECH:
        system = wp.speech_system(state, seat)
        raw = await chat_completion(
            base_url=base_url,
            api_key=api_key,
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
        )
        data = parse_json_object(raw)
        public = str(data.get("public_speech", "……"))
        inner = str(data.get("inner_monologue", "（无）"))
        _record_inner(state, seat, inner)
        eng.submit_speech(state, seat, public)
        return

    if phase == Phase.DAY_VOTE:
        system = wp.vote_system(state, seat)
        raw = await chat_completion(
            base_url=base_url,
            api_key=api_key,
            model=model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
        )
        data = parse_json_object(raw)
        target = int(data["target_seat"])
        if target not in _valid_targets_vote(state, seat):
            raise ValueError(f"vote target {target} invalid")
        _record_inner(state, seat, f"我投票放逐 {target} 号。")
        eng.submit_vote(state, seat, target)
        return
