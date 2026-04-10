from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.config import settings
from app.game import engine as eng
from app.game.models import Faction, GameState, Phase, Role
from app.llm.ai_step import run_one_ai_step

from .schemas import (
    ActionPick,
    ActionSpeech,
    ActionVote,
    CreateSessionBody,
    PlayerPublic,
    SessionView,
    StepBody,
)

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@dataclass
class _Bundle:
    state: GameState
    base_url: str
    api_key: Optional[str]
    model: str
    temperature: float
    mock: bool


_STORE: dict[str, _Bundle] = {}
_SESSION_LOCKS: dict[str, asyncio.Lock] = {}


def _session_lock(session_id: str) -> asyncio.Lock:
    """同一局内串行所有 /step 与 /action，避免并发 LLM 回调写状态导致阶段错乱。"""
    if session_id not in _SESSION_LOCKS:
        _SESSION_LOCKS[session_id] = asyncio.Lock()
    return _SESSION_LOCKS[session_id]


def _view(state: GameState, human_seat: int) -> SessionView:
    if human_seat != state.human_seat:
        raise HTTPException(status_code=403, detail="human_seat mismatch")

    me = state.players[human_seat]
    wolf_mates = None
    seer_checks = None
    my_role = me.role
    my_faction: Optional[str] = "wolf" if me.faction() == Faction.WOLF else "good"

    if state.phase != Phase.GAME_OVER and me.alive:
        if me.role == Role.WEREWOLF:
            wolf_mates = [p.seat for p in state.players if p.role == Role.WEREWOLF and p.seat != human_seat]
        if me.role == Role.SEER:
            seer_checks = [c.model_dump() for c in state.seer_checks if c.seer_seat == human_seat]

    role_reveal = None
    if state.phase == Phase.GAME_OVER:
        role_reveal = [
            PlayerPublic(seat=p.seat, role=p.role.value, is_human=p.is_human, alive=p.alive)
            for p in state.players
        ]
        wolf_mates = None
        seer_checks = None

    actor = eng.current_actor(state)
    waiting = None
    if actor:
        waiting = {"kind": actor[0], "seat": actor[1]}

    players_summary = [
        PlayerPublic(
            seat=p.seat,
            role=None if state.phase != Phase.GAME_OVER else p.role.value,
            is_human=p.is_human,
            alive=p.alive,
        )
        for p in state.players
    ]

    return SessionView(
        session_id=state.session_id,
        phase=state.phase.value,
        day_index=state.day_index,
        human_seat=state.human_seat,
        public_events=[e.model_dump() for e in state.public_events],
        players_summary=players_summary,
        my_role=my_role.value,
        my_faction=my_faction,
        wolf_mates=wolf_mates,
        seer_checks=seer_checks,
        inner_monologues=state.inner_monologues,
        waiting=waiting,
        winner=state.winner,
        role_reveal=role_reveal,
        vote_ballots={int(k): int(v) for k, v in state.vote_ballots.items()},
        vote_order=list(state.vote_order),
        error=state.error,
    )


@router.post("")
async def create_session(body: CreateSessionBody) -> SessionView:
    st = eng.create_game(body.human_seat, seed=body.seed)
    base = (body.llm.base_url if body.llm and body.llm.base_url else None) or settings.default_llm_base_url
    model = (body.llm.model if body.llm and body.llm.model else None) or settings.default_llm_model
    api_key = (body.llm.api_key if body.llm and body.llm.api_key else None) or settings.default_llm_api_key
    temp = body.llm.temperature if body.llm else 0.7
    _STORE[st.session_id] = _Bundle(
        state=st,
        base_url=base,
        api_key=api_key,
        model=model,
        temperature=temp,
        mock=body.mock_llm,
    )
    return _view(st, body.human_seat)


@router.get("/{session_id}")
def get_session(session_id: str, human_seat: int = Query(..., ge=0, le=6)) -> SessionView:
    b = _STORE.get(session_id)
    if not b:
        raise HTTPException(status_code=404, detail="session not found")
    return _view(b.state, human_seat)


@router.post("/{session_id}/step")
async def step_session(session_id: str, body: StepBody) -> SessionView:
    async with _session_lock(session_id):
        b = _STORE.get(session_id)
        if not b:
            raise HTTPException(status_code=404, detail="session not found")
        st = b.state
        if st.session_id != session_id:
            raise HTTPException(status_code=400, detail="invalid session")

        actor = eng.current_actor(st)
        if not actor:
            return _view(st, body.human_seat)
        kind, _seat = actor
        if kind == "human":
            return _view(st, body.human_seat)

        await run_one_ai_step(
            st,
            base_url=b.base_url,
            api_key=b.api_key,
            model=b.model,
            temperature=b.temperature,
            mock=b.mock,
        )
        return _view(st, body.human_seat)


@router.post("/{session_id}/action/speech")
async def action_speech(session_id: str, body: ActionSpeech) -> SessionView:
    async with _session_lock(session_id):
        b = _STORE.get(session_id)
        if not b:
            raise HTTPException(status_code=404, detail="session not found")
        st = b.state
        eng.submit_speech(st, body.human_seat, body.text)
        return _view(st, body.human_seat)


@router.post("/{session_id}/action/wolf_pick")
async def action_wolf_pick(session_id: str, body: ActionPick) -> SessionView:
    async with _session_lock(session_id):
        b = _STORE.get(session_id)
        if not b:
            raise HTTPException(status_code=404, detail="session not found")
        st = b.state
        eng.submit_wolf_pick(st, body.human_seat, body.target_seat)
        return _view(st, body.human_seat)


@router.post("/{session_id}/action/seer_pick")
async def action_seer_pick(session_id: str, body: ActionPick) -> SessionView:
    async with _session_lock(session_id):
        b = _STORE.get(session_id)
        if not b:
            raise HTTPException(status_code=404, detail="session not found")
        st = b.state
        eng.submit_seer_pick(st, body.human_seat, body.target_seat)
        return _view(st, body.human_seat)


@router.post("/{session_id}/action/vote")
async def action_vote(session_id: str, body: ActionVote) -> SessionView:
    async with _session_lock(session_id):
        b = _STORE.get(session_id)
        if not b:
            raise HTTPException(status_code=404, detail="session not found")
        st = b.state
        eng.submit_vote(st, body.human_seat, body.target_seat)
        return _view(st, body.human_seat)
