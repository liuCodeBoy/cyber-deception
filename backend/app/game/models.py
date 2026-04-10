from __future__ import annotations

from enum import Enum
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class Role(str, Enum):
    WEREWOLF = "werewolf"
    SEER = "seer"
    VILLAGER = "villager"


class Faction(str, Enum):
    WOLF = "wolf"
    GOOD = "good"


class Phase(str, Enum):
    SETUP = "setup"
    NIGHT_WOLF = "night_wolf"
    NIGHT_SEER = "night_seer"
    DAY_SPEECH = "day_speech"
    DAY_VOTE = "day_vote"
    DAY_RESOLVE = "day_resolve"
    GAME_OVER = "game_over"


class DeathReason(str, Enum):
    NONE = "none"
    NIGHT = "night"
    EXILE = "exile"


class PublicEvent(BaseModel):
    kind: Literal["system", "speech", "vote_cast", "vote_summary", "night_summary"]
    day: int
    text: str
    meta: dict = Field(default_factory=dict)


class SeerCheck(BaseModel):
    seer_seat: int
    target_seat: int
    is_wolf: bool


class PlayerState(BaseModel):
    seat: int
    role: Role
    is_human: bool
    alive: bool = True
    death_reason: DeathReason = DeathReason.NONE

    def faction(self) -> Faction:
        return Faction.WOLF if self.role == Role.WEREWOLF else Faction.GOOD


class GameState(BaseModel):
    session_id: str
    seed: Optional[int] = None
    human_seat: int
    day_index: int = 1
    phase: Phase = Phase.SETUP
    players: List[PlayerState]
    public_events: List[PublicEvent] = Field(default_factory=list)
    seer_checks: List[SeerCheck] = Field(default_factory=list)
    inner_monologues: Dict[str, List[str]] = Field(default_factory=dict)

    winner: Optional[Literal["wolf", "good"]] = None
    error: Optional[str] = None

    night_wolf_targets: Dict[int, int] = Field(default_factory=dict)
    night_wolf_queue: List[int] = Field(default_factory=list)
    night_wolf_queue_index: int = 0
    pending_kill: Optional[int] = None
    night_starts_alive: List[int] = Field(default_factory=list)

    speech_order: List[int] = Field(default_factory=list)
    speech_cursor: int = 0

    vote_order: List[int] = Field(default_factory=list)
    vote_ballots: Dict[int, int] = Field(default_factory=dict)
    vote_cursor: int = 0

    model_config = {"extra": "ignore"}
